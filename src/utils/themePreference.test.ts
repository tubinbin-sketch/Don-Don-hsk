import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DARK_THEME_ID, LIGHT_THEME_ID, resolveThemeId } from './themePreference';

test('chưa lưu gì thì theo cài đặt sáng/tối của máy', () => {
  assert.equal(resolveThemeId(null, false), LIGHT_THEME_ID);
  assert.equal(resolveThemeId(null, true), DARK_THEME_ID);
  assert.equal(resolveThemeId('giá-trị-lạ', false), LIGHT_THEME_ID);
});

test('mã chủ đề cũ của người dùng được quy về Sáng hoặc Tối, không bị bỏ qua', () => {
  for (const id of ['classic', 'warm-amber', 'moon-night', 'bamboo-jade', 'midnight-ios', 'classic-amber', 'warm-crimson']) {
    assert.equal(resolveThemeId(id, false), DARK_THEME_ID, id);
  }
  for (const id of ['daylight-pearl', 'halora-sage', 'minimal-ink']) {
    assert.equal(resolveThemeId(id, true), LIGHT_THEME_ID, id);
  }
});

test('public/theme-init.js dùng cùng bảng quy đổi và được nạp trước khi vẽ', () => {
  const root = process.cwd();
  const init = fs.readFileSync(path.resolve(root, 'public/theme-init.js'), 'utf8');
  const sandbox = (stored: string | null, dark: boolean) => {
    let applied = '';
    const fn = new Function('localStorage', 'window', 'document', init);
    fn(
      { getItem: () => stored },
      { matchMedia: () => ({ matches: dark }) },
      { documentElement: { setAttribute: (_: string, v: string) => (applied = v) } }
    );
    return applied;
  };
  for (const id of [null, 'classic', 'bamboo-jade', 'halora-sage', 'daylight-pearl', 'unknown']) {
    for (const dark of [true, false]) {
      assert.equal(sandbox(id, dark), resolveThemeId(id, dark), `${id}/${dark}`);
    }
  }
  const html = fs.readFileSync(path.resolve(root, 'index.html'), 'utf8');
  assert.ok(html.indexOf('/theme-init.js') > 0 && html.indexOf('/theme-init.js') < html.indexOf('/src/main.tsx'));
});
