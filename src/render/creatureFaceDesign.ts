import * as THREE from 'three';
import type { Content, FamilyDefT } from '../core/schema.ts';

type FaceStandard = Content['families']['design']['face'];
type Role = 'eye' | 'mouth' | 'cheek';
const placeholder = new THREE.MeshBasicMaterial();

function bounds(meshes: THREE.Mesh[]): THREE.Box3 {
  const box = new THREE.Box3();
  for (const mesh of meshes) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (mesh.geometry.boundingBox) box.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
  }
  return box;
}

/**
 * Reposition the authored facial pieces on the actual body surface. The input is
 * a detached model in metres. Source geometry and textures remain untouched.
 */
export function standardizeFace(root: THREE.Group, family: FamilyDefT, standard: FaceStandard): void {
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });
  const body = meshes.filter((m) => /_body$/i.test(m.name));
  const box = bounds(body);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const ray = new THREE.Raycaster();
  const direction = new THREE.Vector3(0, 0, -1);
  const surface = (x: number, y: number): THREE.Vector3 | undefined => {
    ray.set(new THREE.Vector3(x, y, box.max.z + size.z), direction);
    return ray.intersectObjects(body, false)[0]?.point;
  };
  const eyeY = box.min.y + size.y * family.design.eyeLine;

  // Holders use body-space coordinates, allowing the same anchors to drive animation.
  const holder = (pieces: THREE.Mesh[], role: Role, side: number, x: number, y: number, width: number, height?: number) => {
    const b = bounds(pieces);
    if (b.isEmpty()) return;
    const old = b.getCenter(new THREE.Vector3()), dims = b.getSize(new THREE.Vector3());
    const hit = surface(x, y);
    if (!hit || dims.x < 1e-6 || dims.y < 1e-6) return;
    const oldHit = surface(old.x, old.y);
    const offset = oldHit ? THREE.MathUtils.clamp(old.z - oldHit.z, -size.z * 0.08, size.z * 0.08) : 0;
    const group = new THREE.Group();
    group.name = `design-${role}-${side}`;
    group.userData.designRole = role;
    group.userData.designSide = side;
    root.add(group);
    group.position.copy(old);
    group.updateMatrixWorld(true);
    for (const piece of pieces) group.attach(piece);
    group.position.set(x, y, hit.z + offset);
    const sx = width / dims.x;
    const sy = height === undefined ? sx : height / dims.y;
    group.scale.set(sx, sy, 1);
    group.userData.designWidth = width;
    group.userData.designHeight = dims.y * sy;
    group.userData.closedDesign = role === 'eye' && (/_(lid_)/i.test(pieces[0].name) || dims.y / dims.x < 0.65);
    group.updateMatrixWorld(true);
  };

  const eyes = meshes.filter((m) => /_(eye_[lr]|lid_-?1)$/i.test(m.name));
  for (const eye of eyes) {
    const b = bounds([eye]), d = b.getSize(new THREE.Vector3());
    const side = Math.sign(b.getCenter(new THREE.Vector3()).x) || 1;
    const closed = /_lid_/i.test(eye.name) || d.y / d.x < 0.65;
    holder([eye], 'eye', side, center.x + side * size.x * standard.eyeSpacing / 2, eyeY,
      size.x * standard.eyeWidth, closed ? undefined : size.y * standard.eyeHeight);
  }

  const mouth = meshes.filter((m) => /_mouth(?:_.*)?$/i.test(m.name));
  const mouthY = eyeY - size.y * (family.design.mouthDrop ?? standard.mouthDrop);
  if (mouth.length) holder(mouth, 'mouth', 0, center.x, mouthY, size.x * standard.mouthWidth);
  else {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 6; i++) {
      const u = i / 3 - 1;
      const p = surface(center.x + u * size.x * standard.mouthWidth / 2, mouthY + (u * u - 0.5) * size.y * standard.mouthDrop / 4);
      if (p) points.push(p.add(new THREE.Vector3(0, 0, standard.surfaceOffset)));
    }
    if (points.length === 7) {
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, size.y * standard.mouthDrop / 12, 6, false);
      const mesh = new THREE.Mesh(geo, placeholder);
      mesh.userData.designMaterial = 'eye';
      root.add(mesh);
      root.updateMatrixWorld(true);
      holder([mesh], 'mouth', 0, center.x, mouthY, size.x * standard.mouthWidth);
    }
  }

  const cheeks = meshes.filter((m) => /_cheek_[lr]$/i.test(m.name));
  const cheekY = eyeY - size.y * standard.cheekDrop;
  for (const side of [-1, 1]) {
    const x = center.x + side * size.x * standard.cheekSpacing / 2;
    const existing = cheeks.filter((m) => Math.sign(bounds([m]).getCenter(new THREE.Vector3()).x - center.x) === side);
    if (existing.length) {
      holder(existing, 'cheek', side, x, cheekY, size.x * standard.cheekWidth, size.y * standard.cheekHeight);
      continue;
    }
    // A softly tapered, surface-conforming blush. Vertex alpha fades at the rim.
    const positions: number[] = [], colors: number[] = [], indices: number[] = [];
    const rings = 4, segments = 16;
    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      for (let j = 0; j < segments; j++) {
        const a = j / segments * Math.PI * 2;
        const p = surface(x + Math.cos(a) * t * size.x * standard.cheekWidth / 2,
          cheekY + Math.sin(a) * t * size.y * standard.cheekHeight / 2);
        if (!p) break;
        positions.push(p.x, p.y, p.z + standard.surfaceOffset);
        colors.push(1, 1, 1, (1 - t * t) * (1 - t * t) * 0.55);
      }
    }
    if (positions.length !== (rings + 1) * segments * 3) continue;
    for (let r = 0; r < rings; r++) for (let j = 0; j < segments; j++) {
      const a = r * segments + j, b = r * segments + (j + 1) % segments, c = a + segments, d = b + segments;
      indices.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, placeholder);
    mesh.userData.designMaterial = 'cheek';
    root.add(mesh);
    root.updateMatrixWorld(true);
    holder([mesh], 'cheek', side, x, cheekY, size.x * standard.cheekWidth, size.y * standard.cheekHeight);
  }
  root.updateMatrixWorld(true);
}
