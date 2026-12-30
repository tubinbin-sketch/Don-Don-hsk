import { cities, type WordPack } from './collection';
import {
  Box3, DirectionalLight, Group, HemisphereLight, InstancedMesh, Material, Mesh, OrthographicCamera,
  PCFShadowMap, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { batchClay } from './batchClay';
import { modelBudget } from './modelBudget';
import type { Place } from '../home/dialogueScenes';
import { bindActor, type Reaction } from './actor';
import { prepareWelcome, prepareClassroom } from './diorama';
import { bindClassroom, bindWelcome } from './gestures';
import type { SceneWord } from './sceneWords';

export type ToyFile = 'welcome' | 'classroom' | WordPack | 'wardrobe' | 'cities' | 'chest' | 'medals';
export interface Pose {
  item?: string;
  avatar?: number;
  decor?: number;
  souvenir?: number;
  open?: boolean;
  wave?: number;
  reaction?: Reaction;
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
  signal: AbortSignal, onFirstDraw: () => void, setting?: Place,
) {
  const [response, station] = await Promise.all([
    fetch('/models/' + file + '.glb', { signal }),
    setting ? import('./lessonSetting') : null,
  ]);
  if (!response.ok) throw new Error('Model unavailable');
  const { scene: model } = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '');
  if (signal.aborted) { disposeModel(model); return; }
  const weak = modelBudget(navigator, window.innerWidth).lite || (canvas.clientWidth > 0 && canvas.clientWidth < 200);
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: !weak });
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
  const actor = file === 'jobs' || file === 'campus';
  if (room) prepareClassroom(model);
  const react = hero ? bindWelcome(model, prepareWelcome(model)) : room ? bindClassroom(model) : null;
  const optimized = new Map<Object3D, ReturnType<typeof bindActor>>();
  let express: ReturnType<typeof bindActor>;
  const pitch = setting ? .16 : hero ? .15 : room ? .36 : file === 'cities' ? .32 : file === 'medals' ? .04 : .19;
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

  const lid = model.getObjectByName('Lid');
  const prize = model.getObjectByName('Prize');
  const motion = matchMedia(calm);
  const ray = new Raycaster();
  // Keep occlusion accurate, even with a desk ornament or a hidden avatar.
  function pick(x: number, y: number): SceneWord | undefined {
    if (!visible || !drawn || (!hero && !room && !setting)) return;
    const meshes: Mesh[] = [];
    model.traverseVisible(node => { if (node instanceof Mesh) meshes.push(node); });
    ray.setFromCamera(new Vector2(x, y), camera);
    let hit: Object3D | null = ray.intersectObjects(meshes, false)[0]?.object ?? null;
    while (hit && !hit.userData.word) hit = hit.parent;
    return hit?.userData.word;
  }
  let yaw = 0, lookX = 0, lookY = 0, targetX = 0, targetY = 0, opening = 0;
  let visible = false, pose: Pose = {}, frame = 0, waveStart = -Infinity;
  let spanX = 5.88, spanY = 5.5;
  let previous = 0, drawn = false, continuous = false, slowFrames = 0, lowPower = false;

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
    // Measure consecutive animation frames only. An idle tab or a slow first
    // shader compile should never lower the quality of the scene.
    if (!lowPower && continuous && now - previous > 40) {
      if (++slowFrames >= 5) {
        lowPower = true;
        key.castShadow = renderer.shadowMap.enabled = false;
        size();
      }
    } else slowFrames = 0;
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
    const progress = Math.max(0, now - waveStart) / (actor ? 760 : 1050);
    const greeting = !motion.matches && progress < 1;
    const phase = greeting ? Math.PI * progress : 0;
    react?.(pose.focusWord, phase, lookX, lookY);
    if (actor) {
      express?.(pose.reaction, phase);
      const lift = setting || (pose.reaction && express) ? 0 : Math.sin(phase);
      pivot.rotation.x = pitch + .16 * lift * Math.sin(phase * 3);
      pivot.rotation.z = .09 * lift;
      turn.rotation.y += .19 * lift;
    }
    renderer.render(scene, camera);
    if (!drawn) { drawn = true; onFirstDraw(); }
    continuous = greeting || Math.abs(target - opening) + Math.abs(targetX - lookX) + Math.abs(targetY - lookY) > .003;
    if (continuous) requestDraw();
  }
  function requestDraw() {
    if (visible && !frame && !signal.aborted) frame = requestAnimationFrame(draw);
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
    const cap = lowPower ? 1 : weak ? 1.2 : 2;
    const ratio = Math.min(cap, devicePixelRatio, (lowPower ? 800 : 1280) / Math.max(w, h));
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) renderer.setSize(w, h, false);
    requestDraw();
  }
  const observer = new ResizeObserver(size);
  observer.observe(canvas);
  function resetMotion() {
    lookX = lookY = targetX = targetY = 0;
    waveStart = -Infinity;
    continuous = false;
    requestDraw();
  }
  motion.addEventListener('change', resetMotion);
  signal.addEventListener('abort', () => {
    observer.disconnect();
    motion.removeEventListener('change', resetMotion);
    cancelAnimationFrame(frame);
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
      else {
        cancelAnimationFrame(frame);
        frame = 0;
        resetMotion();
      }
    },
    pick,
    pose(next: Pose) {
      if ((hero || room || setting) && next.focusWord !== pose.focusWord) {
        // Only the baked materials are unique to one object in the lesson.
        // Shared source materials (e.g. the eyes) retain their original colour.
        model.traverse(node => {
          if (!(node instanceof Mesh) || !node.material.vertexColors) return;
          let parent = node.parent;
          while (parent && !parent.userData.word) parent = parent.parent;
          node.material.emissive.setHex(parent && parent.userData.word === next.focusWord ? 0x52330c : 0);
        });
      }
      if (actor && next.reaction !== pose.reaction) {
        waveStart = next.reaction && !motion.matches ? performance.now() : -Infinity;
      }
      if ((react || actor) && next.wave && pose.wave !== next.wave && !motion.matches) waveStart = performance.now();
      if (hero) {
        model.position.y = -1.67;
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
          const rig = actor ? bindActor(selected) : undefined;
          if (!rig) batchClay(selected);
          if (setting && station && actor) selected.add(station.buildSetting(setting));
          optimized.set(selected, rig);
        }
        express = optimized.get(selected);
        express?.(undefined, 0);
        model.children.forEach(o => { o.visible = o === selected; });
        model.position.setScalar(0);
        turn.rotation.y = pivot.rotation.x = yaw = 0;
        pivot.updateMatrixWorld(true);
        const bounds = new Box3().setFromObject(selected, true);
        model.position.copy(bounds.getCenter(new Vector3())).negate();
        const dim = bounds.getSize(new Vector3());
        spanX = Math.hypot(dim.x, dim.z) * (setting ? .99 : 1.05);
        spanY = (dim.y + Math.sin(pitch) * Math.max(dim.x, dim.z)) * (setting ? 1.02 : 1.11);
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
