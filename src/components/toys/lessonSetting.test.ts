import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, Box3, Vector3 } from 'three';
import { dialogueScenes } from '../home/dialogueScenes';
import { buildSetting } from './lessonSetting';
import { modelBudget } from './modelBudget';
import { sceneWord } from './sceneWords';
import { recordingFor, offlineRecordings } from '../../utils/recordingCatalog';

test('All situation exercises have an accessible counterpart and full audio, even without WebGL', () => {
  const actors = new Set();
  for (const scene of dialogueScenes) {
    actors.add(scene.actor);
    const stage = buildSetting(scene.id);
    const targets = stage.children.flatMap(child => child.userData.word || []);
    assert.deepEqual(targets.sort(), scene.words.slice().sort());
    assert.equal(stage.children.length, 4);
    let meshes = 0;
    stage.traverse(child => { if (child instanceof Mesh) meshes++; });
    assert.equal(meshes, 4);
    const size = new Box3().setFromObject(stage, true).getSize(new Vector3());
    assert.ok(size.x < 5.6 && size.x > 5 && size.y < 4 && size.z < 3.5);
    const clips = [...scene.words.map(word => sceneWord(word).hanzi),
      ...scene.turns.flatMap(turn => [turn.question[0], turn.response[0]])];
    for (const text of clips) {
      const model = recordingFor(text, 'xiaoxiao');
      assert.ok(model && offlineRecordings.includes(model), text);
    }
  }
  assert.equal(actors.size, 4);
});

test('Poster first for saver, slow networks or old devices. Medium phones render with the smaller budget.', () => {
  for (const device of [{ connection: { saveData: true } }, { deviceMemory: 2 }, { hardwareConcurrency: 2 },
    { connection: { effectiveType: 'slow-2g' } }, { connection: { downlink: .5 } }]) {
    assert.deepEqual(modelBudget(device, 1000), { manual: true, lite: true });
  }
  assert.deepEqual(modelBudget({}, 375), { lite: true, manual: false });
  assert.deepEqual(modelBudget({ connection: { effectiveType: '3g' } }, 1360), { lite: true, manual: false });
  assert.deepEqual(modelBudget({}, 1440), { lite: false, manual: false });
});
