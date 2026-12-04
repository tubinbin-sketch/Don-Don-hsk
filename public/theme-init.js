// Đặt chủ đề trước lần vẽ đầu tiên để trang không nháy từ tối sang sáng.
// Là file riêng (không nội tuyến) vì Content-Security-Policy chặn script nội tuyến.
// Bảng quy đổi phải khớp src/utils/themePreference.ts (có test so khớp).
(function () {
  var LIGHT = 'daylight-pearl';
  var DARK = 'classic';
  var MAP = {
    'jade-pearl': 'jade-pearl', 'sakura-pearl': 'sakura-pearl', 'sky-pearl': 'sky-pearl', 'burgundy-pearl': 'burgundy-pearl',
    'daylight-pearl': LIGHT, 'halora-sage': LIGHT, 'minimal-ink': LIGHT,
    classic: DARK, 'warm-amber': DARK, 'moon-night': DARK, 'bamboo-jade': DARK,
    'classic-amber': DARK, 'midnight-ios': DARK, 'warm-crimson': DARK
  };
  var theme;
  try { theme = MAP[localStorage.getItem('hanu_ui_theme')]; } catch (e) {}
  if (!theme) {
    var dark = false;
    try { dark = window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) {}
    theme = dark ? DARK : LIGHT;
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
