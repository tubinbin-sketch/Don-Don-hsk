/*
 * Nạp vào service worker của PWA (workbox.importScripts trong vite.config.ts).
 * Bấm thông báo nhắc giữ chuỗi: đưa tab ứng dụng đang mở lên trước, không có
 * thì mở trang Tổng quan.
 */
self.addEventListener('notificationclick', (event) => {
  if (event.notification.tag !== 'dondon-streak-reminder') return;
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const sameOrigin = clients.find((c) => new URL(c.url).origin === self.location.origin);
      if (sameOrigin) return sameOrigin.focus();
      return self.clients.openWindow(target);
    })
  );
});
