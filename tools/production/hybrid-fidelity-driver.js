// Page-side driver for tools/production/hybrid-fidelity-capture.mjs. Evaluated inside the real app page (desktop shell or Studio);
// it only talks to the app's own `window.pb.world` (PocketWorld) so every frame comes from the product renderer and shader.
(() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const W = () => window.pb.world;
  const F = (window.__fid = { orig: null, saved: null });

  F.ready = async (timeout = 90000) => {
    const t0 = Date.now();
    while (!(window.pb && window.pb.world && window.pb.world.props && window.pb.world.props.length)) {
      if (Date.now() - t0 > timeout) throw new Error('world not ready');
      await sleep(100);
    }
    await sleep(500);
    return true;
  };

  F.info = () => {
    const w = W();
    const gl = w.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
      tier: w.tierId, pixelRatio: w.renderer.getPixelRatio(), width: w.canvas.clientWidth, height: w.canvas.clientHeight,
      canvas: [w.canvas.width, w.canvas.height], props: w.props.length, cutaway: w.cutaway, rep: w.propFactory.current,
      devicePixelRatio: window.devicePixelRatio, userAgent: navigator.userAgent,
    };
  };

  /** Clear weather, noon, nothing animating: every capture of a tree sees the same light, wind phase and time. */
  F.freeze = async ({ hour = 12, time = 3, pixelRatio = null, studio = false } = {}) => {
    const w = W();
    w.clock.paused = true;
    w.clock.hour = hour;
    if (w.setWeatherPreview) w.setWeatherPreview('clear');
    if (w.setSeasonPreview) w.setSeasonPreview('summer');
    for (let i = 0; i < 40; i++) w.update(0.1);
    w.clock.hour = hour;
    if (pixelRatio) w.renderer.setPixelRatio(pixelRatio);
    if (studio && window.pb.vp) window.pb.vp.paused = true;
    else w.update = () => {};
    w.time = time;
    w.uniforms.uTime.value = time;
    w.cutaway = false;
    w.applyLighting();
    return F.info();
  };

  /**
   * The creature-focus cutaway the product uses, driven by hand (the solo scene has no creature): the hole opens through whatever
   * lies between the camera and this world-space point, with the radius/softness/backing from content/environment camera.cutaway.
   */
  F.setFocus = (p) => {
    const w = W();
    const f = w.uniforms.uFocus.value;
    if (!p) { f.w = 0; return false; }
    const cut = w.content.environment.camera.cutaway;
    f.set(p[0], p[1], p[2], cut.radius);
    w.uniforms.uFocusShape.value.set(cut.softness, cut.fadeDistance, cut.backing, w.cutGroundY);
    return true;
  };

  /** Let the world's own LOD logic (auto / blend crossfades) reach its steady state for the current camera. */
  F.settle = () => { const w = W(); for (let i = 0; i < 6; i++) w.stepCamera(0.25); };

  /** World-space box of the tree prop while it is drawn as the runtime mesh (the common reference frame for every view). */
  F.bounds = () => {
    const w = W();
    const g = w.props[0].group;
    g.updateWorldMatrix(true, true);
    let box = null;
    g.traverse((o) => {
      if (!o.isMesh || !o.userData.visual || o.userData.lod === 'proxy' || o.userData.lod === 'sprite') return;
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      box = box ? box.union(b) : b;
    });
    return { min: box.min.toArray(), max: box.max.toArray(), prop: g.position.toArray(), center: w.center.toArray() };
  };

  F.setRep = async (rep, options) => {
    const w = W();
    if (options) {
      Object.assign(w.propFactory.visuals.options, options);
      w.propFactory.visuals.invalidate();
    }
    await w.setRepresentation(rep);
    return F.info();
  };

  F.hideProps = (hidden) => { for (const p of W().props) p.group.visible = !hidden; };

  F.meshes = () => {
    const out = [];
    W().props[0].group.traverse((o) => { if (o.isMesh && o.userData.visual && !o.userData.lod) out.push(o); });
    return out;
  };

  F.meshTextures = () => F.meshes().map(({ material }) => ['map', 'normalMap', 'roughnessMap'].map((slot) => {
    const image = material[slot]?.image;
    return [image?.width ?? 0, image?.height ?? 0];
  }));

  /** Load a GLB through the sandbox helper (src/__fidelity.ts) and keep its geometry + textures for `useModel`. */
  F.loadModel = async (key, url, normalizeHeight) => {
    const m = await import('/src/__fidelity.ts');
    F.models = F.models || {};
    F.models[key] = await m.loadModel(url, normalizeHeight);
    return { key, triangles: F.models[key].triangles, bounds: F.models[key].bounds };
  };

  /**
   * Draw the given model through the world's own mesh material (same patched shader, uniforms, shadows): the runtime GLB mesh is
   * swapped for it in place; null restores the runtime mesh.
   */
  F.useModel = (key) => {
    const meshes = F.meshes();
    if (!F.saved) F.saved = meshes.map((m) => ({ m, geometry: m.geometry, maps: { map: m.material.map, normalMap: m.material.normalMap, metalnessMap: m.material.metalnessMap, roughnessMap: m.material.roughnessMap }, pos: m.position.clone(), quat: m.quaternion.clone(), scale: m.scale.clone(), material: m.material }));
    const saved = F.saved;
    if (!key) {
      for (const s of saved) { s.m.geometry = s.geometry; Object.assign(s.m.material, s.maps); s.m.position.copy(s.pos); s.m.quaternion.copy(s.quat); s.m.scale.copy(s.scale); s.m.material.needsUpdate = true; }
      F.saved = null;
      return 'runtime';
    }
    const model = F.models[key];
    const first = saved[0];
    first.m.geometry = model.geometry;
    first.m.position.set(0, 0, 0); first.m.quaternion.identity(); first.m.scale.set(1, 1, 1);
    Object.assign(first.m.material, model.maps);
    first.m.material.needsUpdate = true;
    for (const s of saved.slice(1)) s.m.visible = false;
    return key;
  };

  /**
   * Fixed camera: yaw/pitch in the rig's convention, look-at point in world metres, and the visible vertical extent in metres
   * (the rig's fov is kept; distance follows). Smoothing is bypassed with snapCamera, so a view is exactly reproducible.
   */
  F.view = ({ yaw, pitch, target, hv, size = null }) => {
    const w = W();
    if (size) w.resize(size, size);
    const c = w.center;
    w.rig.framing = 'diorama';
    w.rig.yaw = yaw; w.rig.pitch = pitch; w.rig.zoom = 1;
    w.rig.offset.set(target[0] - c.x, target[1] - c.y, target[2] - c.z);
    w.rig.fitDist = hv / 2 / Math.tan((w.rig.fov * Math.PI) / 360);
    w.cameraMode = 'rig';
    w.snapCamera();
    w.stepCamera(0);
    const p = w.camera.position;
    return { camera: [p.x, p.y, p.z], fov: w.camera.fov, rig: { yaw, pitch, hv } };
  };

  /** Hand the sprite/mesh switch to the world exactly as at runtime (auto) and report what each part of the prop shows. */
  F.parts = () => {
    const out = [];
    W().props[0].group.traverse((o) => { if (o.isMesh && o.userData.visual) out.push({ lod: o.userData.lod ?? 'mesh', visible: o.visible }); });
    return out;
  };

  F.capture = () => {
    const w = W();
    w.stepCamera(0);
    return w.capture();
  };

  F.stats = () => {
    const w = W();
    const info = w.renderer.info;
    return { calls: info.render.calls, triangles: info.render.triangles, textures: info.memory.textures, geometries: info.memory.geometries };
  };
})();
