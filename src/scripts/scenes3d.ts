/**
 * Scene 3D legate allo scroll, con il modello praemedica-corpo.glb (BodyParts3D, CC BY 4.0)
 * nella resa radiografica di src/lib/radiografia.js.
 *  - [data-scene="tac"]: il corpo, sdraiato sul lettino, scorre dentro l'anello della TAC;
 *    il piano di scansione si illumina e il contatore arriva a 128 strati.
 *  - [data-scene="moc"]: lo scheletro ruota e si illuminano, una alla volta, le zone che la MOC misura.
 * La sezione si ferma (pin) mentre si scorre; i passi di testo seguono lo scroll.
 * Three.js e il modello si caricano solo vicino alla sezione. Con riduzione del movimento o senza
 * WebGL restano i testi, tutti visibili.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const reduced = document.documentElement.classList.contains('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const scenes = [...document.querySelectorAll<HTMLElement>('[data-scene]')];

const MOC_GROUPS: string[][] = [
  ['osso_first_lumbar_vertebra', 'osso_second_lumbar_vertebra', 'osso_third_lumbar_vertebra', 'osso_fourth_lumbar_vertebra', 'osso_fifth_lumbar_vertebra'],
  ['osso_right_hip_bone', 'osso_left_hip_bone', 'osso_right_femur', 'osso_left_femur'],
  ['osso_right_radius', 'osso_left_radius', 'osso_right_ulna', 'osso_left_ulna'],
];

if (scenes.length && !reduced && hasWebGL()) {
  document.documentElement.classList.add('scenes3d');
  scenes.forEach(setup);
} else {
  scenes.forEach((s) => s.classList.add('is-static'));
}

function hasWebGL() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

function steps(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>('[data-step]')];
}

function setup(root: HTMLElement) {
  const kind = root.dataset.scene as 'tac' | 'moc';
  const list = steps(root);
  const count = root.querySelector<HTMLElement>('[data-scan-count]');
  const state = { progress: 0, step: -1 };
  let onProgress: (p: number) => void = () => {};

  const setStep = (i: number) => {
    if (i === state.step) return;
    state.step = i;
    list.forEach((el, k) => el.classList.toggle('is-on', k === i));
  };
  setStep(0);

  /* sezione ferma mentre si scorre: i passi avanzano con lo scroll */
  ScrollTrigger.create({
    trigger: root, start: 'top top', end: () => `+=${innerHeight * (list.length + 0.4)}`,
    pin: root.querySelector('[data-scene-pin]') ?? true, scrub: true, anticipatePin: 1,
    onUpdate: (self) => {
      state.progress = self.progress;
      setStep(Math.min(list.length - 1, Math.floor(self.progress * list.length * 0.999)));
      if (count) count.textContent = String(Math.round(128 * Math.min(1, self.progress * 1.15)));
      onProgress(self.progress);
    },
  });

  const stage = root.querySelector<HTMLElement>('[data-scene-stage]')!;
  const io = new IntersectionObserver(async (e) => {
    if (!e[0].isIntersecting) return;
    io.disconnect();
    const [THREE, { GLTFLoader }, lib] = await Promise.all([
      import('three'), import('three/addons/loaders/GLTFLoader.js'), import('../lib/radiografia.js'),
    ]);
    const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/models/praemedica-corpo.glb`);
    const api = kind === 'tac' ? buildTac(THREE, gltf.scene, lib, stage) : buildMoc(THREE, gltf.scene, lib, stage);
    onProgress = api.progress;
    api.progress(state.progress);
    stage.classList.add('is-ready');
  }, { rootMargin: '600px' });
  io.observe(stage);
}

type Lib = { creaRadiografia: (root: any) => any; opticalMaterial: (style: string, depthTest?: boolean) => any };

function renderer3(THREE: typeof import('three'), stage: HTMLElement) {
  const canvas = stage.querySelector('canvas')!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, innerWidth < 760 ? 1.5 : 1.75));
  return renderer;
}

/* ---------------------------------------------------------------- TAC */
function buildTac(THREE: typeof import('three'), model: import('three').Object3D, lib: Lib, stage: HTMLElement) {
  const renderer = renderer3(THREE, stage);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 40);

  /* corpo sdraiato sulla schiena, testa verso l'anello */
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  model.position.sub(center);
  const k = 1.8 / size.y;
  const body = new THREE.Group();
  body.add(model);
  body.scale.setScalar(k);
  body.rotation.x = -Math.PI / 2;
  const patient = new THREE.Group();
  patient.add(body);
  const atlas = lib.creaRadiografia(model);
  atlas.setSkin(0.9);
  /* qui il corpo deve rispettare la profondità: quando entra nel foro, la carrozzeria lo copre */
  model.traverse((o: any) => { if (o.isMesh && o.material?.isShaderMaterial) o.material.depthTest = true; });

  const white = new THREE.MeshStandardMaterial({ color: 0xf3f5f6, roughness: 0.38, metalness: 0.04 });
  const grey = new THREE.MeshStandardMaterial({ color: 0xc9d1d5, roughness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x8b979d, roughness: 0.6 });

  /* misure (in metri, circa): foro di 70 cm, corpo sul lettino nella metà bassa del foro */
  const BORE = 0.62, DEPTH = 0.78, HALF = 1.02, CORNER = 0.32;
  const bodyH = size.z * k;
  const cradleTop = -0.3;

  /* carrozzeria: un blocco squadrato con angoli arrotondati e il foro rotondo */
  const shape = new THREE.Shape();
  shape.moveTo(-HALF + CORNER, -HALF);
  shape.lineTo(HALF - CORNER, -HALF); shape.quadraticCurveTo(HALF, -HALF, HALF, -HALF + CORNER);
  shape.lineTo(HALF, HALF - CORNER); shape.quadraticCurveTo(HALF, HALF, HALF - CORNER, HALF);
  shape.lineTo(-HALF + CORNER, HALF); shape.quadraticCurveTo(-HALF, HALF, -HALF, HALF - CORNER);
  shape.lineTo(-HALF, -HALF + CORNER); shape.quadraticCurveTo(-HALF, -HALF, -HALF + CORNER, -HALF);
  const hole = new THREE.Path();
  hole.absarc(0, 0, BORE, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const housingGeo = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 6, curveSegments: 96 });
  housingGeo.translate(0, 0, -DEPTH / 2);
  const housing = new THREE.Mesh(housingGeo, white);
  housing.position.y = 0.02;
  /* interno del foro, più scuro, e bordo grigio sul davanti */
  const liner = new THREE.Mesh(new THREE.CylinderGeometry(BORE + 0.002, BORE + 0.002, DEPTH + 0.1, 96, 1, true), new THREE.MeshStandardMaterial({ color: 0xd9e0e3, roughness: 0.7, side: THREE.BackSide }));
  liner.rotation.x = Math.PI / 2;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(BORE + 0.03, 0.03, 16, 128), grey);
  lip.position.z = DEPTH / 2 + 0.05;
  /* fascia grigia in basso, come sulle TAC vere */
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.06, 0.16, DEPTH + 0.06), dark);
  skirt.position.y = -HALF + 0.03;

  /* arco di luce che ruota attorno al corpo (la sorgente dei raggi) + piano di scansione */
  /* sul bordo frontale del foro, dove si vede girare */
  const spinner = new THREE.Group();
  const arc = new THREE.Mesh(new THREE.TorusGeometry(BORE + 0.03, 0.024, 10, 64, Math.PI * 0.5), new THREE.MeshBasicMaterial({ color: 0x4dd7ff }));
  const arc2 = new THREE.Mesh(new THREE.TorusGeometry(BORE + 0.03, 0.018, 10, 64, Math.PI * 0.25), new THREE.MeshBasicMaterial({ color: 0x8fd69a }));
  arc2.rotation.z = Math.PI;
  spinner.add(arc, arc2);
  spinner.position.z = DEPTH / 2 + 0.085;
  const plane = new THREE.Mesh(new THREE.CircleGeometry(BORE - 0.02, 96), new THREE.MeshBasicMaterial({ color: 0x4dd7ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));

  const gantry = new THREE.Group();
  gantry.add(housing, liner, lip, skirt, spinner, plane);
  housing.position.y = 0; liner.position.y = 0;
  gantry.position.y = 0.02;
  scene.add(gantry);

  /* lettino: piedistallo fisso davanti alla TAC, culla che scorre con il paziente */
  const pedH = cradleTop - 0.14 + HALF;
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.42, pedH, 1.0), grey);
  pedestal.position.set(0, -HALF + pedH / 2, 1.45);
  const pedTop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 1.1), white);
  pedTop.position.set(0, cradleTop - 0.1, 1.45);
  scene.add(pedestal, pedTop);
  const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 2.2), white);
  cradle.position.y = cradleTop - 0.025;
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 2.0), new THREE.MeshStandardMaterial({ color: 0x5f6b72, roughness: 0.8 }));
  pad.position.y = cradleTop + 0.0125;
  body.position.y = cradleTop + 0.025 + bodyH / 2;
  patient.add(cradle, pad);
  scene.add(patient);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x9fb3bd, 1.3));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(2.5, 3, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdff4ff, 0.6);
  fill.position.set(-3, 1, -2);
  scene.add(fill);

  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const d = w / h < 1 ? 6.2 : 5.1;
    camera.position.set(d * 0.66, d * 0.3, d * 0.72);
    camera.lookAt(0, -0.15, 0.35);
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  let p = 0, shown = 0, speed = 0, visible = true;
  new IntersectionObserver((e) => { const was = visible; visible = e[0].isIntersecting; if (visible && !was) loop(); }).observe(stage);
  function loop() {
    if (!visible) return;
    shown += (p - shown) * 0.1;
    /* passo 1: il paziente è sul lettino davanti alla TAC; passo 2: il lettino entra e l'anello ruota;
       passo 3: la scansione prosegue lungo il corpo */
    const into = THREE.MathUtils.smoothstep(shown, 0.22, 1);
    patient.position.z = 1.45 - into * 1.75;
    const scanning = shown > 0.3 ? 1 : 0;
    speed += ((scanning ? 0.16 : 0.004) - speed) * 0.05;
    spinner.rotation.z -= speed;
    (plane.material as import('three').MeshBasicMaterial).opacity = scanning * (0.07 + 0.08 * Math.abs(Math.sin(performance.now() / 240)));
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  loop();
  return { progress: (v: number) => { p = v; } };
}

/* ---------------------------------------------------------------- MOC */
function buildMoc(THREE: typeof import('three'), model: import('three').Object3D, lib: Lib, stage: HTMLElement) {
  const renderer = renderer3(THREE, stage);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 40);

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  model.position.sub(center);
  const body = new THREE.Group();
  body.add(model);
  scene.add(body);
  const atlas = lib.creaRadiografia(model);
  atlas.setLayer('organi', false);
  atlas.setSkin(0.22);

  /* una mesh luminosa per ogni gruppo di ossa misurate */
  model.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const glow = lib.opticalMaterial('attivo');
  const groups = MOC_GROUPS.map((names) => {
    const g = new THREE.Group();
    const c = new THREE.Box3();
    names.forEach((n) => {
      const m = atlas.byName.get(n) as import('three').Mesh | undefined;
      if (!m) return;
      const geo = (m.geometry as import('three').BufferGeometry).clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      const mesh = new THREE.Mesh(geo, glow);
      mesh.renderOrder = 40;
      g.add(mesh);
      c.expandByObject(m);
    });
    g.visible = false;
    model.add(g);
    return { g, center: c.isEmpty() ? new THREE.Vector3() : c.getCenter(new THREE.Vector3()) };
  });
  atlas.select(MOC_GROUPS[0][0]);

  let dist = 3;
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const fov = THREE.MathUtils.degToRad(camera.fov);
    dist = (size.y * 1.05) / (2 * Math.tan(fov / 2));
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  let active = -1, p = 0;
  const look = new THREE.Vector3(), want = new THREE.Vector3();
  let zoom = 1, rot = 0;
  const setActive = (i: number) => {
    if (i === active) return;
    active = i;
    groups.forEach((g, k) => { g.g.visible = k === i; });
    atlas.select(MOC_GROUPS[i][0]);
  };

  let visible = true, t0 = performance.now();
  new IntersectionObserver((e) => { const was = visible; visible = e[0].isIntersecting; if (visible && !was) { t0 = performance.now(); loop(); } }).observe(stage);
  function loop() {
    if (!visible) return;
    const now = performance.now(), dt = Math.min(0.05, (now - t0) / 1000);
    t0 = now;
    setActive(Math.min(groups.length - 1, Math.floor(p * groups.length * 0.999)));
    const c = groups[active].center;
    want.set(0, c.y * 0.85, 0);
    look.lerp(want, 0.06);
    zoom += (0.62 - zoom) * 0.05;
    rot += dt * 0.35;
    body.rotation.y = Math.sin(rot) * 0.6;
    camera.position.set(0, look.y + size.y * 0.04, dist * zoom);
    camera.lookAt(look);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  setActive(0);
  loop();
  return { progress: (v: number) => { p = v; } };
}
