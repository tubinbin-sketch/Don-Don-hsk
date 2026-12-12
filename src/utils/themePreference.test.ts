import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DARK_THEME_ID,
  JADE_THEME_ID,
  LIGHT_THEME_ID,
  LIGHT_THEME_IDS,
  SAKURA_THEME_ID,
  SELECTABLE_THEME_IDS,
  SKY_THEME_ID,
  BURGUNDY_THEME_ID,
  isLightThemeId,
  resolveThemeId,
} from './themePreference';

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

test('chủ đề Ngọc bích được giữ nguyên, không bị quy về Sáng', () => {
  assert.equal(resolveThemeId(JADE_THEME_ID, false), JADE_THEME_ID);
  assert.equal(resolveThemeId(JADE_THEME_ID, true), JADE_THEME_ID);
  assert.deepEqual([...SELECTABLE_THEME_IDS], [
    LIGHT_THEME_ID,
    SAKURA_THEME_ID,
    JADE_THEME_ID,
    SKY_THEME_ID,
    BURGUNDY_THEME_ID,
    DARK_THEME_ID,
  ]);
});

test('Hồng dịu và Xanh trời được giữ nguyên và tính là nền sáng', () => {
  for (const id of [SAKURA_THEME_ID, SKY_THEME_ID, BURGUNDY_THEME_ID]) {
    assert.equal(resolveThemeId(id, true), id);
    assert.equal(isLightThemeId(id), true);
  }
  assert.equal(isLightThemeId(DARK_THEME_ID), false);
});

test('mỗi chủ đề chọn được đều có bảng token riêng trong index.css', () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  for (const id of SELECTABLE_THEME_IDS) {
    assert.ok(css.includes(`[data-theme="${id}"]`), `thiếu token cho ${id}`);
  }
  // Các luật dành riêng cho chủ đề tối phải loại trừ mọi chủ đề nền sáng.
  const darkOnly = css.match(/html:not\(\[data-theme="daylight-pearl"\][^\n{]*/g) || [];
  assert.ok(darkOnly.length > 0);
  for (const rule of darkOnly) {
    for (const id of LIGHT_THEME_IDS) {
      assert.ok(rule.includes(id), `luật chủ đề tối chưa loại trừ ${id}: ${rule}`);
    }
  }
  // Luật dành cho nền sáng liệt kê Sáng thì phải liệt kê đủ các chủ đề nền sáng khác.
  const lightLists = css.match(/html\[data-theme="daylight-pearl"\][^{]*\{/g) || [];
  for (const rule of lightLists) {
    if (!rule.includes(',')) continue;
    for (const id of LIGHT_THEME_IDS) {
      assert.ok(rule.includes(`[data-theme="${id}"]`), `luật nền sáng thiếu ${id}: ${rule}`);
    }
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
  for (const id of [null, 'classic', 'bamboo-jade', 'halora-sage', 'daylight-pearl', 'jade-pearl', 'sakura-pearl', 'sky-pearl', 'unknown']) {
    for (const dark of [true, false]) {
      assert.equal(sandbox(id, dark), resolveThemeId(id, dark), `${id}/${dark}`);
    }
  }
  const html = fs.readFileSync(path.resolve(root, 'index.html'), 'utf8');
  assert.ok(html.indexOf('/theme-init.js') > 0 && html.indexOf('/theme-init.js') < html.indexOf('/src/main.tsx'));
});

test('trang giới thiệu kế thừa bảng màu chính và dùng chung màu nút học', () => {
  const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  for (const match of css.matchAll(/(?:\.public-landing|\.academy-[\w-]+)[^{]*\{([^{}]*)\}/g)) {
    assert.doesNotMatch(match[1], /--(?:token|color)-(?:canvas|surface|ink|primary|on-primary|border)[\w-]*\s*:/);
  }
  for (const selector of ['.academy-start', '.public-header-start', '.academy-quick-search button']) {
    const declarations = css.split(selector + ' {')[1]?.split('}')[0] || '';
    assert.match(declarations, /background: var\(--token-primary\)/);
    assert.match(declarations, /color: var\(--token-on-primary\)/);
  }
});
