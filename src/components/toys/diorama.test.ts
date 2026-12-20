import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareClassroom, prepareWelcome } from './diorama';
import { bindClassroom, bindWelcome } from './gestures';
import { sceneWord, sceneWords, type SceneWord } from './sceneWords';

for (const file of ['welcome', 'classroom'] as const) {
  test(file + ' giữ các khớp động và có hình tương ứng với từng từ trong cảnh', async () => {
    const bytes = readFileSync('public/models/' + file + '.glb');
    const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
    const joints = file === 'welcome'
      ? ['Head', 'Wave', 'Eye1', 'Eye-1', 'EyeLight1', 'EyeLight-1']
      : ['Avatar0', 'Avatar1', 'Avatar2', 'Decor0', 'Decor1', 'Decor2'];
    if (file === 'classroom') prepareClassroom(scene);
    const react = file === 'welcome' ? bindWelcome(scene, prepareWelcome(scene)) : bindClassroom(scene);
    react(undefined, 0);
    for (const joint of joints) assert.ok(scene.getObjectByName(joint), joint);

    const targets = new Set<SceneWord>();
    let meshes = 0;
    scene.traverse(node => {
      if (!(node instanceof Mesh)) return;
      meshes++;
      let p: Object3D | null = node;
      while (p && !p.userData.word) p = p.parent;
      if (p) targets.add(p.userData.word);
    });
    const tour: SceneWord[] = sceneWords[file];
    assert.deepEqual(new Set(tour.filter(key => !['hello', 'welcome', 'cheer'].includes(key))), targets);
    assert.equal(new Set(tour).size, tour.length);
    for (const term of tour) {
      const { hanzi, pinyin, meaning } = sceneWord(term);
      assert.match(hanzi, /\p{Script=Han}/u);
      assert.ok(pinyin && meaning);
    }
    // Each original GLB had over 190 draws, excluding the shadow pass.
    assert.ok(meshes <= 25, String(meshes));

    const joint = (name: string) => scene.getObjectByName(name)!;
    const snapshot = () => {
      scene.updateMatrixWorld(true);
      const states: Array<[boolean, number[]]> = [];
      scene.traverse(node => states.push([node.visible, node.matrixWorld.toArray()]));
      return states;
    };
    const rest = snapshot();
    if (file === 'welcome') {
      react('kite', Math.PI / 2);
      assert.ok(joint('Head').rotation.y > 0 && joint('Head').rotation.x < 0);
      assert.ok(joint('Smile').visible);
      react('bag', Math.PI / 2);
      assert.ok(joint('Head').rotation.y < 0 && joint('Head').rotation.x > 0);
      react('hello', .72);
      assert.ok(!joint('EyeLight1').visible);
    } else {
      react('classmate', Math.PI / 2);
      assert.ok(joint('MySeat').position.y > joint('lesson-friend').position.y);
      react('friend', Math.PI / 2);
      assert.ok(joint('MySeat').position.y < joint('lesson-friend').position.y);
      react('book', Math.PI / 2);
      assert.ok(joint('lesson-book').position.y > 0);
    }
    // Switching words mid-gesture, then entering reduced motion, restores
    // every joint and hidden detail without waiting for another frame.
    for (const term of tour) {
      react(term, .86);
      react(term, 0);
      assert.deepEqual(snapshot(), rest, term);
    }
  });
}
