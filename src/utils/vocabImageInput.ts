// Match img-src in server/securityHeaders.ts. Object URLs are temporary, never stored.
const IMAGE_ORIGINS = new Set([
  'https://upload.wikimedia.org',
  'https://www.gstatic.com',
  'https://i.ytimg.com',
]);

export function isAllowedImageUrl(value: string, origin: string): boolean {
  if (!value) return true;
  try {
    const url = value.startsWith('/') ? new URL(value, origin) : new URL(value);
    if (url.username || url.password || !['https:', 'http:'].includes(url.protocol)) return false;
    return url.origin === origin || IMAGE_ORIGINS.has(url.origin) ||
      (url.protocol === 'https:' && !url.port && url.hostname.endsWith('.googleusercontent.com'));
  } catch {
    return false;
  }
}

export async function compressVocabImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    const scale = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/webp', 0.82);
    if (data.startsWith('data:image/webp;base64,')) return data;
    const jpeg = canvas.toDataURL('image/jpeg', 0.82);
    if (!jpeg.startsWith('data:image/jpeg;base64,')) throw new Error('Image encoding failed');
    return jpeg;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
