import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { PREBUILT_TOPIC_DECKS } from './notebooksAndTopics';

const dir = join(process.cwd(), 'src/fonts');
const css = readFileSync(join(dir, 'hanzi.css'), 'utf8');
const faces = [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map(([, block]) => {
  const file = block.match(/(hanzi-[\w-]+\.woff2)/)?.[1];
  assert.ok(file, 'expected a local WOFF2 URL');
  const codes = new Set<number>();
  for (const [, start, end] of block.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/g)) {
    for (let n = parseInt(start, 16); n <= parseInt(end ?? start, 16); n++) codes.add(n);
  }
  return { file, codes, lookup: file.startsWith('hanzi-lookup-') };
});

test('Hanzi fonts are local and the offline lesson pack excludes lookup-only subsets', () => {
  assert.doesNotMatch(readFileSync('index.html', 'utf8'), /fonts\.(googleapis|gstatic)\.com/);
  assert.doesNotMatch(css, /https?:/);
  const config = readFileSync('vite.config.ts', 'utf8');
  assert.match(config, /globIgnores:\s*\[[^\]]*hanzi-lookup-\*\.woff2/);
  let initialSize = 0, lessonSize = 0;
  for (const { file, codes, lookup } of faces) {
    const font = readFileSync(join(dir, file));
    assert.equal(font.toString('ascii', 0, 4), 'wOF2', file);
    assert.equal(font.readUInt32BE(8), font.length, file);
    assert.ok(codes.size > 0 && !codes.has(0x41), file);
    if (!lookup) lessonSize += font.length;
    if (file.endsWith('-start.woff2')) initialSize += font.length;
  }
  assert.ok(initialSize > 0 && initialSize < 256 * 1024);
  assert.ok(lessonSize > initialSize && lessonSize < 1280 * 1024);
});

test('startup and offline faces cover dictionary suggestions and the built-in study material', () => {
  const titles = PREBUILT_TOPIC_DECKS.flatMap(d => [d.chineseTitle, ...d.words.map(w => w.hanzi)]);
  const startup = new Set(Array.from('给独体格今天中文你好水词典' + titles.join('')));
  const lessons = new Set<string>();
  for (const name of readdirSync('src/data', { recursive: true, encoding: 'utf8' })) {
    if (!/\.(ts|json)$/.test(name) || name.endsWith('hskDictionary.json') || name.includes('.test.')) continue;
    const text = readFileSync(join('src/data', name), 'utf8');
    for (const [char] of text.matchAll(/\p{Script=Han}/gu)) lessons.add(char);
  }
  assert.ok(lessons.size > 1000);
  for (const family of ['sans-400', 'serif-400', 'serif-700']) {
    const face = (group: string) => faces.find(f => f.file === `hanzi-${family}-${group}.woff2`)!.codes;
    const initial = face('start'), study = face('study');
    for (const char of startup) assert.ok(initial.has(char.codePointAt(0)!), `${family} · ${char}`);
    for (const char of lessons) {
      const code = char.codePointAt(0)!;
      assert.ok(initial.has(code) || study.has(code), `Run build-hanzi-fonts.py for ${family} · ${char}`);
    }
  }
});

test('all basic ideographs and supplementary lookup samples are served once per Sans face', () => {
  const seen = new Set<number>();
  for (const face of faces.filter(f => f.lookup || f.file.startsWith('hanzi-sans-'))) {
    for (const code of face.codes) {
      assert.ok(!seen.has(code), `duplicate: ${String.fromCodePoint(code)}`);
      seen.add(code);
    }
  }
  for (let code = 0x4e00; code <= 0x9fff; code++) assert.ok(seen.has(code), String.fromCodePoint(code));
  for (const char of '𠇹𰦭𱇭𱌹') assert.ok(seen.has(char.codePointAt(0)!), char);
});
