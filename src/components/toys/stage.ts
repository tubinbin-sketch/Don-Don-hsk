import { cities, type WordPack } from './collection';
import {
  Box3, DirectionalLight, Group, HemisphereLight, InstancedMesh, Material, Mesh, OrthographicCamera,
  PCFShadowMap, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { batchClay } from './batchClay';
import { prepareWelcome, prepareClassroom } from './diorama';
import type { SceneWord } from './sceneWords';

export type ToyFile = 'welcome' | 'classroom' | WordPack | 'wardrobe' | 'cities' | 'chest' | 'medals';
export interface Pose {
  item?: string;
  avatar?: number;
  decor?: number;
  souvenir?: number;
  open?: boolean;
  wave?: number;
  focusWord?: SceneWord;
}
const calm = '(prefers-reduced-motion: reduce)';
const disposeModel = (model: Group) => {
  const materials = new Set<Material>();
  model.traverse(node => {
    if (node instanceof Mesh) {
      if (node instanceof InstancedMesh) node.dispose();
      node.geometry.dispose();
      for (const m of [node.material].flat()) materials.add(m);
    }
  });
  materials.forEach(m => m.dispose());
};

// The exported models are local, untextured meshes. No render loop runs while idle.
export async function createStage(
  canvas: HTMLCanvasElement, context: WebGL2RenderingContext, file: ToyFile,
  signal: AbortSignal, onFirstDraw: () => void,
) {
  const response = await fetch('/models/' + file + '.glb', { signal });
  if (!response.ok) throw new Error('Model unavailable');
  const { scene: model } = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '');
  if (signal.aborted) { disposeModel(model); return; }
  const weak = navigator.hardwareConcurrency <= 4 || window.innerWidth < 600;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new OrthographicCamera(-3, 3, 3, -3, .01, 60);
  camera.position.z = 14;
  const pivot = new Group();
  const turn = new Group();
  scene.add(pivot);
  pivot.add(turn);
  turn.add(model);
  const hero = file === 'welcome';
  const room = file === 'classroom';
  const chest = file === 'chest';
  const single = hero || room || chest;
  const kite = hero ? prepareWelcome(model) : null;
  if (room) prepareClassroom(model);
  const optimized = new WeakSet<Object3D>();
  const pitch = hero ? .15 : room ? .36 : file === 'cities' ? .32 : file === 'medals' ? .04 : .19;
  pivot.rotation.x = pitch;
  const key = new DirectionalLight(0xfff0d9, 2.08);
  key.position.set(-4, 7, 5);
  const rim = new DirectionalLight(0xffecd0, 1.48);
  rim.position.set(3, 5, -4);
  scene.add(key, rim, new HemisphereLight(0xfffaff, 0xf7c9b8, 1.72));
  renderer.shadowMap.enabled = !weak;
  renderer.shadowMap.type = PCFShadowMap;
  key.castShadow = !weak;
  key.shadow.mapSize.setScalar(weak ? 512 : 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: .5, far: 20 });
  key.shadow.normalBias = .026;
  key.shadow.bias = -.00045;
  key.shadow.radius = 3;
  model.traverse(node => {
    if (node instanceof Mesh) {
      node.castShadow = node.receiveShadow = true;
      node.material.side = 0;
    }
  });

  const head = model.getObjectByName('Head');
  const hand = model.getObjectByName('Wave');
  const lid = model.getObjectByName('Lid');
  const prize = model.getObjectByName('Prize');
  const eyes = ['Eye1', 'Eye-1', 'EyeLight1', 'EyeLight-1'].map(n => model.getObjectByName(n));
  const eyeHeights = eyes.map(o => o?.scale.y || 1);
  const motion = matchMedia(calm);
  const ray = new Raycaster();
  // Keep occlusion accurate, even with a desk ornament or a hidden avatar.
  function pick(x: number, y: number): SceneWord | undefined {
    if (!visible || !drawn || (!hero && !room)) return;
    const meshes: Mesh[] = [];
    model.traverseVisible(node => { if (node instanceof Mesh) meshes.push(node); });
    ray.setFromCamera(new Vector2(x, y), camera);
    let hit: Object3D | null = ray.intersectObjects(meshes, false)[0]?.object ?? null;
    while (hit && !hit.userData.word) hit = hit.parent;
    return hit?.userData.word;
  }
  let yaw = 0, lookX = 0, lookY = 0, targetX = 0, targetY = 0, opening = 0;
  let visible = false, pose: Pose = {}, frame = 0, timer = 0, waveStart = -5000, blinkStart = -5000;
  let spanX = 5.88, spanY = 5.5;
  let previous = 0, drawn = false;

  // Only fetch city meshes when the first souvenir is placed on this desk.
  const stands = new Map<number, Group>();
  let loadingCities = false;
  function furnish(next: Pose) {
    const selected = stands.get(next.souvenir ?? -1);
    stands.forEach(stand => { stand.visible = stand === selected; });
    model.traverse(o => {
      if (o.name.startsWith('Avatar')) o.visible = o.name === 'Avatar' + next.avatar;
      if (o.name.startsWith('Decor')) o.visible = !selected && o.name === 'Decor' + next.decor;
    });
  }
  async function loadCities() {
    loadingCities = true;
    try {
      const anchor = model.getObjectByName('Decor0');
      if (!anchor) return;
      const res = await fetch('/models/cities.glb', { signal });
      if (!res.ok) return;
      const { scene: pack } = await new GLTFLoader().parseAsync(await res.arrayBuffer(), '');
      if (signal.aborted) { disposeModel(pack); return; }
      cities.forEach(({ model: name }, i) => {
        const city = pack.getObjectByName(name);
        if (!city) return;
        batchClay(city);
        const stand = new Group();
        stand.add(city);
        stand.updateMatrixWorld(true);
        const box = new Box3().setFromObject(city, true);
        const center = box.getCenter(new Vector3());
        const dim = box.getSize(new Vector3());
        city.position.sub(new Vector3(center.x, box.min.y, center.z));
        stand.scale.setScalar(.94 / Math.max(dim.x, dim.y, dim.z));
        stand.position.copy(anchor.position);
        model.add(stand);
        stands.set(i, stand);
      });
      furnish(pose);
      requestDraw();
    } catch { /* Keep the familiar desk decoration if the pack is unavailable. */ }
    finally { loadingCities = false; }
  }

  function draw(now: number) {
    frame = 0;
    if (!visible || signal.aborted) return;
    const speed = motion.matches ? 1 : 1 - Math.exp(-Math.min(50, now - previous) / 68);
    previous = now;
    const target = pose.open ? 1 : 0;
    opening += (target - opening) * speed;
    lookX += (targetX - lookX) * speed;
    lookY += (targetY - lookY) * speed;
    turn.rotation.y = yaw - (room ? .18 : 0);
    if (lid && prize) {
      lid.rotation.x = -opening * 2.2;
      prize.position.y = opening * 1.48;
      prize.rotation.y = -Math.PI * 2 * opening;
      prize.visible = opening > .18;
    }
    const waveTime = (now - waveStart) / 1050;
    const greeting = !motion.matches && waveTime >= 0 && waveTime < 1;
    const blinkTime = (now - blinkStart) / 185;
    const blinking = !motion.matches && blinkTime >= 0 && blinkTime < 1;
    if (hero && head && hand) {
      const lift = greeting ? Math.sin(Math.PI * waveTime) : 0;
      head.rotation.y = lookX * .23;
      head.rotation.x = lookY * .13;
      head.rotation.z = .045 + lift * .08;
      hand.rotation.z = .42 + lift * (1.07 + .44 * Math.sin(waveTime * Math.PI * 5));
      if (kite) {
        kite.position.y = 3.34 + lift * .17;
        kite.rotation.z = -.26 + lift * .23 * Math.sin(4 * Math.PI * waveTime);
      }
      eyes.forEach((eye, i) => {
        if (eye) eye.scale.y = eyeHeights[i] * (blinking ? 1 - .95 * Math.sin(blinkTime * Math.PI) : 1);
      });
    }
    renderer.render(scene, camera);
    if (!drawn) { drawn = true; onFirstDraw(); }
    if (blinking || greeting || Math.abs(target - opening) + Math.abs(targetX - lookX) + Math.abs(targetY - lookY) > .003) requestDraw();
  }
  function requestDraw() {
    if (visible && !frame && !signal.aborted) frame = requestAnimationFrame(draw);
  }
  function blink() {
    window.clearTimeout(timer);
    if (hero && visible && !motion.matches) {
      timer = window.setTimeout(() => { blinkStart = performance.now(); requestDraw(); blink(); }, 4200);
    }
  }
  function size() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const height = Math.max(spanY, spanX * h / w);
    camera.top = height / 2;
    camera.bottom = -camera.top;
    camera.right = camera.top * w / h;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(weak ? 1.2 : 2, devicePixelRatio, 1280 / Math.max(w, h)));
    renderer.setSize(w, h, false);
    requestDraw();
  }
  const observer = new ResizeObserver(size);
  observer.observe(canvas);
  function resetMotion() { targetX = targetY = 0; blink(); requestDraw(); }
  motion.addEventListener('change', resetMotion);
  signal.addEventListener('abort', () => {
    observer.disconnect();
    motion.removeEventListener('change', resetMotion);
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    disposeModel(model);
    key.shadow.dispose();
    renderer.dispose();
    // Release the old context when paging across packs, but never lose the
    // canvas React keeps mounted during an effect restart.
    if (!canvas.isConnected) renderer.forceContextLoss();
  }, { once: true });

  return {
    show(value: boolean) {
      visible = value;
      if (visible) size();
      blink();
    },
    pick,
    pose(next: Pose) {
      if ((hero || room) && next.focusWord !== pose.focusWord) {
        // Only the baked materials are unique to one object in the lesson.
        // Shared source materials (e.g. the eyes) retain their original colour.
        model.traverse(node => {
          if (!(node instanceof Mesh) || !node.material.vertexColors) return;
          let parent = node.parent;
          while (parent && !parent.userData.word) parent = parent.parent;
          node.material.emissive.setHex(parent && parent.userData.word === next.focusWord ? 0x52330c : 0);
        });
      }
      if (hero) {
        model.position.y = -1.67;
        if (next.wave && pose.wave !== next.wave) waveStart = performance.now();
      } else if (room) {
        model.position.y = -1.75;
        spanX = 7.65; spanY = 6.55;
        furnish(next);
        if ((next.souvenir ?? -1) >= 0 && !stands.size && !loadingCities) void loadCities();
      } else if (chest) {
        model.position.y = -1.69;
        spanX = 4; spanY = 4.27;
      } else if (!single && next.item && pose.item !== next.item) {
        const selected = model.getObjectByName(next.item);
        if (!selected) throw new Error('Unknown model');
        if (!optimized.has(selected)) {
          batchClay(selected);
          optimized.add(selected);
        }
        model.children.forEach(o => { o.visible = o === selected; });
        model.position.setScalar(0);
        turn.rotation.y = pivot.rotation.x = yaw = 0;
        pivot.updateMatrixWorld(true);
        const bounds = new Box3().setFromObject(selected, true);
        model.position.copy(bounds.getCenter(new Vector3())).negate();
        const dim = bounds.getSize(new Vector3());
        spanX = Math.hypot(dim.x, dim.z) * 1.05;
        spanY = (dim.y + Math.sin(pitch) * Math.max(dim.x, dim.z)) * 1.11;
        pivot.rotation.x = pitch;
      }
      const resize = pose.item !== next.item || !drawn;
      pose = next;
      if (resize) size();
      else requestDraw();
    },
    rotate(angle: number) { yaw = angle; requestDraw(); },
    look(x: number, y: number) {
      if (motion.matches || !visible) return;
      targetX = x; targetY = y; requestDraw();
    },
  };
}
