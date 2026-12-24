// The 3D view of a build: real LDraw parts on Voxel's pale platform.
// mountModel(box, url) loads one packed file from this site and draws it.
import {
  Scene, OrthographicCamera, WebGLRenderer, HemisphereLight, DirectionalLight, Group, Box3, Vector3, Color,
  Mesh, BoxGeometry, CylinderGeometry, InstancedMesh, MeshLambertMaterial, Matrix4, SRGBColorSpace,
  PCFSoftShadowMap, LDrawLoader,
} from "/static/vendor/three.js";

const STUD = 20;                 // LDraw units per stud
const PLATFORM = "#bfe0d5";
const PALE = new Color("#e9efec");
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function platform(box) {
  // A base plate a few studs larger than the model, on the stud grid.
  const pad = 4;
  const x0 = Math.floor(box.min.x / STUD) - pad, x1 = Math.ceil(box.max.x / STUD) + pad;
  const z0 = Math.floor(box.min.z / STUD) - pad, z1 = Math.ceil(box.max.z / STUD) + pad;
  const w = x1 - x0, d = z1 - z0;
  const group = new Group();
  const paint = new MeshLambertMaterial({ color: PLATFORM });
  const slab = new Mesh(new BoxGeometry(w * STUD, 6, d * STUD), paint);
  slab.position.set((x0 + w / 2) * STUD, box.min.y - 7, (z0 + d / 2) * STUD);
  slab.receiveShadow = true;
  group.add(slab);
  if (w * d < 6000) {
    const studs = new InstancedMesh(new CylinderGeometry(6, 6, 4, 14), paint, w * d);
    const place = new Matrix4();
    let i = 0;
    for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) {
      place.setPosition((x0 + x + 0.5) * STUD, box.min.y - 3.6, (z0 + z + 0.5) * STUD);
      studs.setMatrixAt(i++, place);
    }
    studs.receiveShadow = true;
    group.add(studs);
  }
  return group;
}

function loadGroup(text) {
  const loader = new LDrawLoader();
  loader.smoothNormals = true;
  return new Promise((resolve, reject) => {
    try { loader.parse(text, resolve, reject); } catch (err) { reject(err); }
  });
}

export async function mountModel(box, url, options = {}) {
  const response = await fetch(url);
  if (!response.ok) {
    let message = "The 3D view could not load.";
    try { message = (await response.json()).error || message; } catch (_) { /* not JSON */ }
    throw new Error(message);
  }
  const model = await loadGroup(await response.text());
  const turn = new Group();
  turn.rotation.x = Math.PI;     // LDraw's y axis points down
  turn.add(model);

  const scene = new Scene();
  scene.add(turn);
  scene.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(turn);
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());

  // A model that lies flat is shown from higher up.
  const lean = options.tilt ?? (size.y < Math.hypot(size.x, size.z) * 0.3 ? 0.95 : 0.46);

  const materials = new Map();   // material -> its paler twin, for parts already placed
  const pale = (m) => {
    if (!materials.has(m)) {
      const twin = m.clone();
      if (twin.color?.isColor) twin.color.copy(m.color).lerp(PALE, options.fade ?? 0.62);
      materials.set(m, twin);
    }
    return materials.get(m);
  };

  const own = new Map();         // mesh or line -> the material it was loaded with
  const parts = [...model.children];
  let steps = 0;
  for (const part of parts) {
    const step = part.userData.buildingStep || 0;
    steps = Math.max(steps, step + 1);
    part.userData.home = part.position.y;
    part.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = node.receiveShadow = true;
        for (const m of [].concat(node.material)) {
          if ("roughness" in m) { m.roughness = 0.62; m.metalness = 0; m.envMapIntensity = 0; }
          m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1;
        }
      }
      if (node.isConditionalLine) node.visible = false;
      if (node.isMesh || node.isLineSegments) own.set(node, node.material);
    });
  }

  if (options.platform !== false) scene.add(platform(bounds));
  scene.add(new HemisphereLight("#ffffff", "#c9d4cf", 2.5));
  const sun = new DirectionalLight("#ffffff", 2.0);
  const far = size.length();
  // The light comes from over the viewer's left shoulder, whichever side is the front.
  const from = (options.turn ?? Math.PI + 0.62) - 0.75;
  sun.position.copy(center).add(new Vector3(Math.sin(from), 1.15, Math.cos(from)).multiplyScalar(far));
  sun.target.position.copy(center);
  sun.castShadow = options.shadow !== false;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -far, right: far, top: far, bottom: -far, near: 1, far: far * 4 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 1.2;
  scene.add(sun, sun.target);

  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  box.replaceChildren(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none;cursor:grab";
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", options.label || "3D view of the build. Arrow keys turn it.");

  const camera = new OrthographicCamera(-1, 1, 1, -1, -20000, 20000);
  const view = { turn: options.turn ?? Math.PI + 0.62, tilt: lean, zoom: 1 };
  let span = 1;
  function frame() {
    const c = Math.cos(view.tilt);
    camera.position.set(center.x + Math.sin(view.turn) * c * far * 2, center.y + Math.sin(view.tilt) * far * 2,
      center.z + Math.cos(view.turn) * c * far * 2);
    camera.lookAt(center);
    camera.zoom = view.zoom;
    camera.updateProjectionMatrix();
  }
  function resize() {
    const w = Math.max(1, box.clientWidth), h = Math.max(1, box.clientHeight);
    renderer.setSize(w, h, false);
    // Room for the model and the platform around it, from any side.
    const edge = options.platform === false ? 0 : 9.6 * STUD;
    const wide = Math.hypot(size.x + edge, size.z + edge);
    const tall = size.y * Math.cos(lean) + wide * Math.sin(lean);
    span = Math.max(tall, wide / (w / h)) * 1.03 / 2;
    camera.left = -span * w / h; camera.right = span * w / h; camera.top = span; camera.bottom = -span;
    draw();
  }

  let queued = false, falling = 0, dead = false;
  function draw() {
    if (queued || dead) return;
    queued = true;
    requestAnimationFrame((now) => {
      queued = false;
      let moving = false;
      if (falling) {
        const t = Math.min(1, (now - falling) / 420), lift = Math.pow(1 - t, 3) * 46;
        for (const part of parts) if (part.userData.fresh) part.position.y = part.userData.home - lift;
        moving = t < 1;
        if (!moving) falling = 0;
      }
      if (spinning && !held && !still()) { view.turn += 0.0035; moving = true; }
      frame();
      renderer.render(scene, camera);
      if (moving) draw();
    });
  }

  // Dragging turns the model; the wheel zooms only while the view has focus, so the page still scrolls.
  let held = null, spinning = !!options.spin;
  canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; spinning = false; canvas.style.cursor = "grabbing"; });
  canvas.addEventListener("pointermove", (e) => {
    if (!held) return;
    view.turn -= (e.clientX - held[0]) * 0.008;
    view.tilt = Math.min(1.45, Math.max(-0.2, view.tilt + (e.clientY - held[1]) * 0.006));
    held = [e.clientX, e.clientY];
    draw();
  });
  const drop = () => { held = null; canvas.style.cursor = "grab"; };
  canvas.addEventListener("pointerup", drop);
  canvas.addEventListener("pointercancel", drop);
  canvas.addEventListener("wheel", (e) => {
    if (document.activeElement !== canvas) return;
    e.preventDefault();
    view.zoom = Math.min(5, Math.max(0.6, view.zoom * Math.exp(-e.deltaY * 0.0012)));
    draw();
  }, { passive: false });
  canvas.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key];
    if (!by || options.keys === false) return;
    e.preventDefault(); e.stopPropagation(); spinning = false;
    view.turn += by[0]; view.tilt = Math.min(1.45, Math.max(-0.2, view.tilt + by[1]));
    draw();
  });

  const watcher = new ResizeObserver(resize);
  watcher.observe(box);
  resize();

  return {
    steps,
    /** Show the build after page n (from 0). Parts added on page n keep their color; the rest go pale. */
    showStep(n, animate) {
      for (const part of parts) {
        const step = part.userData.buildingStep || 0;
        part.visible = step <= n;
        part.userData.fresh = step === n;
        part.position.y = part.userData.home;
        part.traverse((node) => {
          const paint = own.get(node);
          if (paint) node.material = step === n ? paint : Array.isArray(paint) ? paint.map(pale) : pale(paint);
        });
      }
      falling = animate && !still() ? performance.now() : 0;
      draw();
    },
    showAll() {
      for (const part of parts) {
        part.visible = true; part.userData.fresh = false; part.position.y = part.userData.home;
        part.traverse((node) => { if (own.has(node)) node.material = own.get(node); });
      }
      draw();
    },
    /** Pictures of single parts: {"3001.dat|4": data URL}, drawn with this same renderer. */
    partPictures(wanted) {
      const out = {};
      const small = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      small.outputColorSpace = SRGBColorSpace;
      small.setSize(160, 160, false);
      const stage = new Scene();
      stage.add(new HemisphereLight("#ffffff", "#c9d4cf", 2.5));
      const lamp = new DirectionalLight("#ffffff", 2.0);
      lamp.position.set(-0.55, 1.1, 0.85);
      stage.add(lamp);
      const eye = new OrthographicCamera(-1, 1, 1, -1, -5000, 5000);
      for (const part of parts) {
        const key = String(part.userData.fileName || "").toLowerCase().replace(/\\/g, "/") + "|" + part.userData.colorCode;
        if (!wanted.has(key) || out[key]) continue;
        const copy = part.clone(true);
        copy.visible = true;
        copy.matrixAutoUpdate = true;
        copy.position.set(0, 0, 0); copy.quaternion.identity(); copy.scale.set(1, 1, 1);
        const holder = new Group();
        holder.rotation.x = Math.PI;
        holder.add(copy);
        stage.add(holder);
        holder.updateMatrixWorld(true);
        const b = new Box3().setFromObject(holder), mid = b.getCenter(new Vector3()), r = b.getSize(new Vector3()).length() / 2;
        eye.left = eye.bottom = -r; eye.right = eye.top = r;
        eye.position.copy(mid).add(new Vector3(0.62, 0.75, 1).multiplyScalar(r * 2));
        eye.lookAt(mid);
        eye.updateProjectionMatrix();
        small.render(stage, eye);
        out[key] = small.domElement.toDataURL("image/png");
        stage.remove(holder);
      }
      small.dispose();
      small.forceContextLoss();
      return out;
    },
    look(turnTo, tiltTo) { view.turn = turnTo; if (tiltTo !== undefined) view.tilt = tiltTo; draw(); },
    close() { dead = true; watcher.disconnect(); renderer.dispose(); renderer.forceContextLoss(); },
    canvas,
  };
}

/** One still picture of a model, as a data URL. */
export async function modelPicture(url, width, height) {
  const box = document.createElement("div");
  box.style.cssText = `position:fixed;left:-9999px;top:0;width:${width}px;height:${height}px`;
  document.body.append(box);
  let view = null;
  try {
    view = await mountModel(box, url, {});
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    return view.canvas.toDataURL("image/webp", 0.9);
  } finally { view?.close(); box.remove(); }
}

/** What the Stage shows while a build runs: bricks landing on the platform, in no special shape. */
export function mountStack(box) {
  const scene = new Scene();
  const N = 12, U = 20;
  const bounds = new Box3(new Vector3(-N / 2 * U + 80, 0, -N / 2 * U + 80), new Vector3(N / 2 * U - 80, 0, N / 2 * U - 80));
  scene.add(platform(bounds));
  scene.add(new HemisphereLight("#ffffff", "#c9d4cf", 2.5));
  const sun = new DirectionalLight("#ffffff", 2);
  sun.position.set(-300, 620, 420);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -300, right: 300, top: 300, bottom: -300, near: 1, far: 2000 });
  sun.shadow.bias = -0.001; sun.shadow.normalBias = 1.5;
  scene.add(sun);
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const canvas = renderer.domElement;
  canvas.style.cssText = "display:block;width:100%;height:100%";
  canvas.setAttribute("aria-hidden", "true");
  box.replaceChildren(el2(canvas));
  function el2(node) { const d = document.createElement("div"); d.append(node); return d; }
  const camera = new OrthographicCamera(-1, 1, 1, -1, -4000, 4000);
  const paints = ["#d6281f", "#f1efe6", "#35568a", "#d8b06a", "#2b2f36", "#9aa3ab"].map((c) => new MeshLambertMaterial({ color: c }));
  const stud = new CylinderGeometry(6, 6, 4, 16);
  const heights = new Map();   // "x,z" -> how many layers are there
  let bricks = [], last = 0, dead = false;

  function drop(now) {
    if (bricks.length >= 46) { for (const b of bricks) scene.remove(b.mesh); bricks = []; heights.clear(); }
    const [w, d] = [[2, 2], [4, 2], [2, 4], [2, 1], [1, 2]][Math.floor(Math.random() * 5)];
    let best = null;
    for (let i = 0; i < 7; i++) {   // the lowest of a few random places
      const x = Math.floor(Math.random() * (9 - w)) - 4, z = Math.floor(Math.random() * (9 - d)) - 4;
      let h = 0;
      for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) h = Math.max(h, heights.get((x + a) + "," + (z + b)) || 0);
      if (!best || h < best.h) best = { x, z, h };
    }
    for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) heights.set((best.x + a) + "," + (best.z + b), best.h + 1);
    const paint = paints[Math.floor(Math.random() * paints.length)];
    const mesh = new Group();
    const body = new Mesh(new BoxGeometry(w * U - 0.6, 23.6, d * U - 0.6), paint);
    body.castShadow = body.receiveShadow = true;
    mesh.add(body);
    for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) {
      const s = new Mesh(stud, paint);
      s.position.set((a + 0.5 - w / 2) * U, 13.8, (b + 0.5 - d / 2) * U);
      s.castShadow = true;
      mesh.add(s);
    }
    mesh.position.set((best.x + w / 2) * U, 0, (best.z + d / 2) * U);
    scene.add(mesh);
    bricks.push({ mesh, y: best.h * 24 + 8, t: now });
  }
  function resize() {
    const w = Math.max(1, box.clientWidth), h = Math.max(1, box.clientHeight), half = Math.max(230, 200 / (w / h));
    renderer.setSize(w, h, false);
    Object.assign(camera, { left: -half * w / h, right: half * w / h, top: half, bottom: -half });
    camera.position.set(500, 560, 700);
    camera.lookAt(0, 55, 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  function loop(now) {
    if (dead) return;
    if (now - last > 900) { last = now; drop(now); }
    for (const b of bricks) {
      const t = Math.min(1, (now - b.t) / 380);
      b.mesh.position.y = b.y + Math.pow(1 - t, 2) * 170;
    }
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(box);
  if (still()) { for (let i = 0; i < 18; i++) drop(-9999); for (const b of bricks) b.mesh.position.y = b.y; }
  else requestAnimationFrame(loop);
  resize();
  return { close() { dead = true; watcher.disconnect(); renderer.dispose(); } };
}
