// Génère les images envoyées par le bot :
// - bannières futuristes (même dessin que l'aperçu du site)
// - image transparente très large pour les annonces « pleine largeur »
const zlib = require('zlib');
const NABanner = require('./banner');

let canvasLib = null;
try {
  canvasLib = require('@napi-rs/canvas');
} catch {
  console.warn('[render] @napi-rs/canvas absent : les bannières générées seront ignorées (npm install @napi-rs/canvas)');
}

const avatarCache = new Map();
async function loadAvatar(url) {
  if (!canvasLib || !/^https?:\/\//.test(url || '')) return null;
  if (avatarCache.has(url)) return avatarCache.get(url);
  try {
    const res = await fetch(url);
    const buf = Buffer.from(await res.arrayBuffer());
    const img = await canvasLib.loadImage(buf);
    if (avatarCache.size > 200) avatarCache.clear();
    avatarCache.set(url, img);
    return img;
  } catch {
    return null;
  }
}

async function renderBanner(opts, avatarUrl) {
  if (!canvasLib) return null;
  const c = canvasLib.createCanvas(NABanner.W, NABanner.H);
  const ctx = c.getContext('2d');
  const avatar = avatarUrl ? await loadAvatar(avatarUrl) : null;
  NABanner.draw(ctx, { ...opts, avatar, font: 'sans-serif' });
  return c.toBuffer('image/png');
}

// ---- PNG transparent 1200×1, sans dépendance
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
let spacer = null;
function wideSpacer() {
  if (spacer) return spacer;
  const w = 1200, h = 1;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h); // filtre 0 + pixels transparents
  spacer = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return spacer;
}

module.exports = { renderBanner, wideSpacer, hasCanvas: () => !!canvasLib };
