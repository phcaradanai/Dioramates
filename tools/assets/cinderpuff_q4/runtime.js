import * as T from 'three';
import { fetchContent } from '../../../src/core/content.ts';
import { LightRig, sampleTime } from '../../../src/render/lighting.ts';
import { MaterialLibrary, createWorldUniforms } from '../../../src/render/materials.ts';
import { buildStudioEnvMap } from '../../../src/render/studioEnv.ts';
import { NativeVariantRig, registerVariantModel } from '../../../src/render/variantRig.ts';
import { preloadPropModels } from '../../../src/render/propModels.ts';
import { initPhysics } from '../../../src/world/characterPhysics.ts';
import { PocketWorld } from '../../../src/world/world.ts';

const id = new URLSearchParams(location.search).get('id') || 'CIN-008';
const species = id.startsWith('NOC-') ? 'noctule' : id.startsWith('NIM-') ? 'nimbus' : 'cinderpuff';
const degrees = Math.PI / 180;
const bounds = (object) => new T.Box3().setFromObject(object, true);

function fixedCamera(yaw, tilt, span, target) {
  const camera = new T.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 0.05, 30);
  camera.position.set(Math.sin(yaw * degrees) * Math.cos(tilt * degrees),
    Math.sin(tilt * degrees), Math.cos(yaw * degrees) * Math.cos(tilt * degrees));
  camera.position.multiplyScalar(4).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

function take(renderer, scene, camera, size) {
  renderer.setSize(size, size, false);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL();
}

function projectedHeight(rig, camera) {
  const minMax = new T.Box3();
  const vertex = new T.Vector3();
  for (const mesh of rig.pickables) {
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      minMax.expandByPoint(vertex.fromBufferAttribute(positions, i)
        .applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
    }
  }
  return minMax;
}

function lookdev(content) {
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color('#efebe5');
  scene.environment = buildStudioEnvMap(renderer, content.environment.studio);
  const floor = new T.Mesh(new T.PlaneGeometry(50, 50), new T.MeshStandardMaterial({ color: '#dfd9d1', roughness: .92 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const neutral = new T.Group();
  neutral.add(new T.HemisphereLight(0xffffff, 0xb6a89c, 1.25));
  const key = new T.DirectionalLight(0xffffff, 1.85);
  key.position.set(2, 4, 3);
  key.castShadow = true;
  key.shadow.camera.left = key.shadow.camera.bottom = -1;
  key.shadow.camera.right = key.shadow.camera.top = 1;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = .008;
  neutral.add(key);
  scene.add(neutral);
  const daylight = new LightRig();
  scene.add(daylight.group);
  daylight.group.visible = false;
  return { renderer, scene, daylight, neutral };
}

async function register(variant, url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Failed to load ' + url);
  await registerVariantModel(variant, await response.arrayBuffer());
}

function takeWorld(world) {
  world.snapCamera();
  return world.capture();
}

async function exerciseWorld(content, images, idleOnly) {
  await Promise.all([initPhysics(), preloadPropModels(content)]);
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const world = new PocketWorld({
    canvas, content, mode: 'desktop', tier: content.desktop.quality.default,
    devCreatureRoster: [{ id: 'solstice-proof', name: content.families.families[species].variants[id].label, species, variant: id,
      spawnTile: content.scene.creatures[0].spawnTile }],
  });
  try {
    world.resize(800, 600);
    world.setWeatherPreview('clear');
    const agent = world.agents[0];
    if (!(agent.rig instanceof NativeVariantRig)) throw new Error('Expected shared native rig');
    await agent.rig.ready;
    world.applyCameraPreset(content.environment.camera.default, true);

    const step = () => world.update(1 / 60);
    for (let i = 0; i < 12; i++) step();
    images['game-diorama'] = takeWorld(world);
    world.rig.framing = 'creature';
    world.rig.zoom = content.environment.camera.framings.creature.zoom;
    images['game-idle'] = takeWorld(world);
    if (species === 'noctule') {
      const day = world.clock.hour;
      world.clock.hour = content.environment.timeKeys.find(key => key.hour === 0).hour;
      world.applyLighting();
      images['game-night'] = takeWorld(world);
      world.clock.hour = day;
      world.applyLighting();
    }
    if (idleOnly) return { webglError: world.renderer.getContext().getError() };
    const start = agent.pos.clone();
    const startCell = world.nav.cellAt(start.x, start.z);
    let goal;
    for (const [dx, dz] of [[.55, 0], [-.55, 0], [0, .55], [0, -.55]]) {
      const cell = world.nav.cellAt(start.x + dx, start.z + dz);
      if (cell?.walkable && startCell && world.nav.findPath(startCell, cell)?.length > 1
          && world.nav.lineOfSight(start.x, start.z, start.x + dx, start.z + dz)) {
        goal = [start.x + dx, start.z + dz];
        break;
      }
    }
    if (!goal) throw new Error('Could not find a nearby route from the spawn');
    const yaw = agent.yaw;
    world.call(new T.Vector3(goal[0], start.y, goal[1]));
    let distance = 0;
    let turn = 0;
    for (let i = 0; i < 120; i++) {
      step();
      turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(agent.yaw - yaw), Math.cos(agent.yaw - yaw))));
      if (!images['game-turn'] && turn > .14) images['game-turn'] = takeWorld(world);
      distance = Math.max(distance, agent.pos.distanceTo(start));
      if (!images['game-walk'] && distance > .13 && agent.speed > .10) images['game-walk'] = takeWorld(world);
    }
    const launch = agent.pos.clone();
    let accepted;
    for (const [dx, dz] of [[.47, 0], [-.47, 0], [0, .47], [0, -.47]]) {
      if (agent.requestJump(launch.x + dx, launch.z + dz)) {
        accepted = [launch.x + dx, launch.z + dz];
        break;
      }
    }
    if (!accepted) throw new Error('Hop refused: ' + agent.lastJumpRefusal);
    const phases = new Set();
    let rise = 0;
    const beforeJump = agent.pos.y;
    for (let i = 0; i < 100; i++) {
      step();
      phases.add(agent.jumpPhase);
      const height = agent.pos.y - beforeJump;
      if (height < rise && rise > .045 && !images['game-hop']) images['game-hop'] = takeWorld(world);
      rise = Math.max(rise, height);
      if (phases.has('airborne') && agent.jumpPhase === 'grounded') break;
    }
    images['game-land'] = takeWorld(world);
    const glError = world.renderer.getContext().getError();
    if (glError || !images['game-walk'] || !images['game-turn'] || !images['game-hop']
        || agent.jumpPhase !== 'grounded') throw new Error('Desktop motion capture incomplete');
    return { start: start.toArray(), walkTarget: goal, walkExcursion: distance,
      turnRadians: turn, hopTarget: accepted, hopRise: rise, hopPhases: [...phases],
      landing: agent.pos.toArray(), webglError: glError, info: world.info() };
  } finally {
    world.dispose();
  }
}

window.captureSolstice = async function ({ phase = 'pilot', matchProjection } = {}) {
  const { content, issues } = await fetchContent('/content');
  if (!content) throw new Error(JSON.stringify(issues));
  const variant = content.families.families[species].variants[id];
  const { renderer, scene, neutral, daylight } = lookdev(content);
  const images = {};
  const blob = new T.MeshBasicMaterial({ visible: false });
  const camera = species === 'noctule' ? fixedCamera(19, 9, 1.06, new T.Vector3(0,.295,0)) : species === 'nimbus' ? fixedCamera(21, 10, 1.045, new T.Vector3(.015,.263,-.02)) : fixedCamera(34, 10, 1.06, new T.Vector3(.015,.31,-.065));
  if (phase === 'pilot') {
    await register(variant, '/previous.glb');
    const previous = new NativeVariantRig(species, variant, content, {}, blob);
    scene.add(previous.root);
    await previous.ready;
    previous.applyPose({}, 0);
    images['three-previous'] = take(renderer, scene, camera, 600);
    previous.root.removeFromParent();
    previous.dispose();
  }

  await register(variant, phase === 'r01' ? '/previous.glb' : '/candidate.glb');
  const rig = new NativeVariantRig(species, variant, content, {}, blob);
  scene.add(rig.root);
  await rig.ready;
  rig.applyPose({}, 0);
  const materials = rig.pickables.map((mesh) => ({
    name: mesh.name, material: mesh.material.name, type: mesh.material.type,
    tris: (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3,
    uv: mesh.geometry.hasAttribute('uv'), pigment: mesh.geometry.hasAttribute('color'),
    map: mesh.material.map?.colorSpace, coat: mesh.material.clearcoat,
    transmission: mesh.material.transmission, iridescence: mesh.material.iridescence,
    roughness: mesh.material.roughness, coatRoughness: mesh.material.clearcoatRoughness,
    thickness: mesh.material.thickness, attenuationDistance: Number.isFinite(mesh.material.attenuationDistance) ? mesh.material.attenuationDistance : undefined,
    metalness: mesh.material.metalness, emission: mesh.material.emissive?.getHex(),
  }));
  if (!materials.some((m) => m.map === T.SRGBColorSpace)
      || phase !== 'collection' && !materials.filter((m) => /horn|crest|tail/.test(m.name)).every((m) => m.pigment && m.transmission > 0 && m.transmission < .4 && m.iridescence > 0)) {
    throw new Error('GLTFLoader lost the base map, pigment or transmission');
  }
  if (species !== 'cinderpuff') {
    const body = materials.find(m => m.name.endsWith('_body'));
    if (body?.map !== T.SRGBColorSpace || body.transmission > 0) throw Error('Body map or opacity mismatch');
    if (species === 'noctule') {
      const wings = materials.filter(m => m.name.includes('_wing_'));
      if (wings.length < 2 || wings.some(m => m.map !== T.SRGBColorSpace || m.emission !== 0))
        throw Error('Wing albedo missing');
      if (id === 'NOC-008' && wings.some(m => !(m.iridescence > .4 && m.transmission > .1)))
        throw Error('Nyxora wing optics mismatch');
    }
    if (id === 'NIM-008' && materials.filter(m => m.name.includes('crystal') && m.transmission > .7).length !== 2)
      throw Error('Nebuloom opal pair missing');
    if (id === 'NIM-002' && materials.filter(m => m.name.includes('drop') && m.transmission > .1).length !== 2)
      throw Error('Drizzle drops missing');
  } else if (phase === 'collection') {
    const parts = materials.filter(m => /horn|crest|tail/.test(m.name));
    if (!parts.length || parts.some(m => !m.pigment || m.emission !== 0)) throw Error('Missing thermal pigment');
    if (id === 'CIN-008' && parts.some(m => /crest/.test(m.name)
      ? !(m.thickness > 0 && m.transmission > 0)
      : !(m.metalness > .5 && m.coat > .4 && m.iridescence > 0))) throw Error('SolarGold mismatch');
  }
  if (phase === 'r02' && materials.filter((m) => /horn|crest|tail/.test(m.name))
    .some((m) => !(m.thickness > 0) || m.metalness !== 0 || m.emission !== 0)) {
    throw new Error('Revised optics did not survive GLTFLoader');
  }
  images['three-neutral'] = take(renderer, scene, camera, 600);
  for (const [key, yaw] of [['front', 0], ['side', 90], ['rear', 180]]) {
    images['three-' + key] = take(renderer, scene, fixedCamera(yaw, 10, 1.06, new T.Vector3(0,.31,-.075)), 560);
  }
  const saved = rig.pickables.map((m) => m.material);
  const clay = new T.MeshStandardMaterial({ color: '#aca6a2', roughness: .84 });
  rig.pickables.forEach((m) => { m.material = clay; });
  images['three-clay'] = take(renderer, scene, camera, 600);
  rig.pickables.forEach((m, i) => { m.material = saved[i]; });
  clay.dispose();
  if (species !== 'cinderpuff') {
    const mask = new T.MeshBasicMaterial({color: 0x282335});
    const floor = scene.children.find(o => o.geometry?.type === 'PlaneGeometry');
    if (floor) floor.visible = false;
    rig.pickables.forEach(m => { m.material = mask; });
    images.silhouette = take(renderer, scene, camera, 600);
    rig.pickables.forEach((m, i) => { m.material = saved[i]; });
    if (floor) floor.visible = true;
    mask.dispose();
  }

  neutral.visible = false;
  daylight.group.visible = true;
  const lib = new MaterialLibrary(content, createWorldUniforms());
  const hour = content.environment.clock.startHour;
  daylight.configure(content, new T.Vector3(), 2, { enabled: true, mapSize: 1024 });
  daylight.apply(sampleTime(content.environment.timeKeys, hour, lib), content, lib, scene, renderer);
  const desktopCamera = fixedCamera(45, 33, 1, new T.Vector3(0,.31,-.07));
  const projection = matchProjection
    ? new T.Box3(new T.Vector3(...matchProjection.min), new T.Vector3(...matchProjection.max))
    : projectedHeight(rig, desktopCamera);
  const projectedSize = projection.getSize(new T.Vector3());
  for (const px of [128, 96, 64]) {
    const unitPerPixel = projectedSize.y / px;
    const center = projection.getCenter(new T.Vector3());
    const h = px + 20;
    const w = Math.ceil(projectedSize.x / unitPerPixel) + 20;
    Object.assign(desktopCamera, { left: center.x - w * unitPerPixel / 2, right: center.x + w * unitPerPixel / 2,
      bottom: center.y - h * unitPerPixel / 2, top: center.y + h * unitPerPixel / 2 });
    desktopCamera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    renderer.render(scene, desktopCamera);
    images['desktop-' + px] = renderer.domElement.toDataURL();
  }
  const gl = renderer.getContext();
  const info = { webgl: gl.getParameter(gl.VERSION), three: T.REVISION, webglError: gl.getError(),
    hour, height: rig.worldHeight, minY: rig.solidBounds().min.y, materials };
  if (info.webglError || info.height > 1 || Math.abs(info.minY) > .0001) throw new Error(JSON.stringify({height: info.height, minY: info.minY, webglError: info.webglError}));
  rig.dispose();
  renderer.dispose();
  const motion = await exerciseWorld(content, images, phase === 'r01');
  return { images, info, motion, projection: { min: projection.min.toArray(), max: projection.max.toArray() } };
};
