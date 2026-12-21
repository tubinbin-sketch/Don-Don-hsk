import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bindActor } from './actor';

for (const pack of ['jobs', 'campus']) {
  test(pack + ' renders quiz expressions on the original actors and restores the neutral pose', async () => {
    const bytes = readFileSync('public/models/' + pack + '.glb');
    const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
    let count = 0;
    for (const model of scene.children) {
      const bounds = () => new Box3().setFromObject(model, true);
      const initial = bounds();
      const react = bindActor(model);
      if (pack === 'campus' && !['teacher', 'student'].includes(model.name)) {
        assert.equal(react, undefined);
        continue;
      }
      assert.ok(react, model.name);
      count++;
      let draws = 0;
      model.traverse(node => { if (node instanceof Mesh) draws++; });
      assert.ok(draws <= 4, model.name + ': ' + draws);
      const head = model.getObjectByName('head')!;
      const eyes = head.getObjectByName('eyes')!;
      const smile = head.getObjectByName('smile')!;
      react('celebrate', Math.PI / 2);
      assert.ok(eyes.scale.y < .5 && smile.scale.x > 1);
      react('celebrate', Math.PI / 8);
      assert.ok(head.rotation.x > 0);
      react('encourage', Math.PI / 2);
      assert.ok(head.rotation.z > .1 && eyes.scale.y > 1);
      react('celebrate', 0);
      assert.ok(smile.scale.x > 1 && head.rotation.x === 0);
      react('encourage', 0);
      assert.ok(head.rotation.z > 0 && eyes.scale.y > 1);
      react(undefined, 0);
      assert.equal(head.rotation.z, 0);
      assert.equal(eyes.scale.y, 1);
      assert.equal(smile.scale.x, 1);
      const restored = bounds();
      assert.ok(initial.min.distanceTo(restored.min) < .00001 && initial.max.distanceTo(restored.max) < .00001);
    }
    assert.equal(count, pack === 'jobs' ? 10 : 2);
  });
}
