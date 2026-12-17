import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { outfits } from '../../utils/passport';
import { computeAchievements } from '../../utils/achievements';
import { cities, medals, objects, wordPacks } from './collection';

function modelNames(file: string, rootsOnly = false) {
  const bytes = readFileSync('public/models/' + file + '.glb');
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  const names = gltf.nodes.map((node: { name: string }) => node.name);
  return rootsOnly ? gltf.scenes[gltf.scene].nodes.map((i: number) => names[i]) : names;
}

function assertPoster(name: string) {
  const image = readFileSync('public/models/' + name + '.webp');
  assert.equal(image.toString('ascii', 8, 12), 'WEBP', name);
  assert.equal(image.readUInt32LE(4) + 8, image.length, name);
}

test('Each selectable word, city and achievement has a distinct model and a static poster', () => {
  const achievements = computeAchievements({
    streakDays: 0, learnedWords: 0, reviewedToday: 0, dailyGoal: 10, questsDone: 0, questsTotal: 3,
  });
  assert.equal(cities.length, 6);
  assert.equal(new Set(objects.map(o => o.model)).size, 110);
  for (const item of objects.filter(o => o.file === 'fruit')) {
    assert.equal(item.image, '/models/' + item.model + '.webp');
  }
  assert.deepEqual(Object.keys(medals).sort(), achievements.map(a => a.id).sort());
  const collections = {
    ...Object.fromEntries(Object.keys(wordPacks).map(file => [file, objects.filter(o => o.file === file).map(o => o.model)])),
    wardrobe: outfits.map(o => o.model),
    cities: cities.map(c => c.model),
    medals: Object.values(medals),
  };
  for (const [file, items] of Object.entries(collections)) {
    assert.equal(new Set(items).size, items.length);
    assert.deepEqual(modelNames(file, true).sort(), items.sort());
    items.forEach(assertPoster);
  }
});

test('Animated parts and fallback images cover the mascot, all desk choices and both chest states', () => {
  const rigs = {
    welcome: ['Head', 'Wave', 'Eye1', 'Eye-1', 'EyeLight1', 'EyeLight-1'],
    classroom: ['Avatar0', 'Avatar1', 'Avatar2', 'Decor0', 'Decor1', 'Decor2'],
    chest: ['Lid', 'Prize'],
  };
  for (const [file, parts] of Object.entries(rigs)) {
    const names = modelNames(file);
    for (const part of parts) assert.ok(names.includes(part), part);
    assertPoster(file);
  }
  assertPoster('opened');
  for (let avatar = 0; avatar < 3; avatar++) {
    for (let decor = 0; decor < 3; decor++) {
      if (avatar || decor) assertPoster('desk' + avatar + decor);
    }
  }
});
