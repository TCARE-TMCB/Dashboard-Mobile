// Penyimpanan bot foto branding outlet (Vercel Blob privat) dan pemanggil API Telegram.
//
// Struktur blob:
//   branding/sf/<telegramId>.json          pendaftaran SF {tgId, nama, username, sf, kabupaten, status, at}
//   branding/sesi/<telegramId>.json        langkah percakapan yang sedang berjalan
//   branding/rec/<YYYY-MM>/<id>.json       satu kiriman foto {id, sf, kabupaten, kategori, outletId, outletNama, catatan, foto[], at}
//   branding/foto/<YYYY-MM>/<id>_<n>.jpg   file foto
//   branding/idx/<YYYY-MM>.json            cache gabungan rekaman per bulan (dibangun ulang otomatis)
const crypto = require('crypto');
const { put, get, del, list } = require('@vercel/blob');

const KATEGORI = [
  { id: 'full', label: 'Full Branding' },
  { id: 'lite', label: 'Lite Branding' },
  { id: 'poster', label: 'Poster' },
  { id: 'stkperdana', label: 'Sticker Perdana' },
  { id: 'aboard', label: 'A-Board' },
  { id: 'layar', label: 'Layar Toko' },
  { id: 'shopsign', label: 'Shopsign' },
  { id: 'tentcard', label: 'Tent Card' },
  { id: 'stketalase', label: 'Sticker Etalase' },
  { id: 'dmyperdana', label: 'Dummy Perdana' },
  { id: 'dmyvoucher', label: 'Dummy Voucher Fisik' },
];
const katLabel = (id) => (KATEGORI.find((k) => k.id === id) || {}).label || id;

async function readJson(path) {
  try {
    const r = await get(path, { access: 'private', useCache: false });
    if (!r || r.statusCode !== 200) return null;
    return JSON.parse(await new Response(r.stream).text());
  } catch (e) {
    return null;
  }
}
async function writeJson(path, obj) {
  await put(path, JSON.stringify(obj), { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60 });
}
async function remove(paths) {
  const a = [].concat(paths).filter(Boolean);
  if (a.length) { try { await del(a); } catch (e) { /* sudah tidak ada */ } }
}
async function listAll(prefix) {
  const out = [];
  let cursor;
  do {
    const r = await list({ prefix, cursor, limit: 1000 });
    out.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
}

// Bulan & waktu dalam WITA (Lombok, UTC+8)
const wita = (d = new Date()) => new Date(d.getTime() + 8 * 3600 * 1000);
const bulanNow = () => wita().toISOString().slice(0, 7);
const newId = () => Date.now().toString(36) + crypto.randomBytes(4).toString('hex');

// ---- Telegram
function token() {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t || !/^\d+:[A-Za-z0-9_-]{30,}$/.test(t)) throw new Error('TELEGRAM_BOT_TOKEN belum diatur di Vercel.');
  return t;
}
const hasToken = () => { try { token(); return true; } catch (e) { return false; } };
// Kunci rahasia webhook diturunkan dari SESSION_SECRET + token, jadi tidak perlu variabel tambahan.
function webhookSecret() {
  const s = process.env.SESSION_SECRET || '';
  return crypto.createHmac('sha256', s).update('tg-webhook:' + token()).digest('base64url').slice(0, 64);
}
async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error('Telegram ' + method + ': ' + (j.description || r.status));
  return j.result;
}
async function tgFile(fileId) {
  const f = await tg('getFile', { file_id: fileId });
  if (!f || !f.file_path) throw new Error('File Telegram tidak ditemukan.');
  const r = await fetch(`https://api.telegram.org/file/bot${token()}/${f.file_path}`);
  if (!r.ok) throw new Error('Gagal mengunduh foto dari Telegram.');
  return Buffer.from(await r.arrayBuffer());
}

// Data SF dari Scorecard (untuk pendaftaran)
async function daftarSF() {
  const j = await readJson('scorecard/current.json');
  const d = j && j.data;
  if (!d || !Array.isArray(d.sf)) return { kabupaten: [], sf: [] };
  const kabupaten = Array.isArray(d.kabupaten) ? d.kabupaten : [...new Set(d.sf.map((s) => s.kabupaten))];
  const sf = d.sf.filter((s) => s && s.nama).map((s) => ({ nama: String(s.nama), kabupaten: String(s.kabupaten || '') }));
  return { kabupaten, sf };
}

module.exports = { KATEGORI, katLabel, readJson, writeJson, remove, listAll, put, get, bulanNow, wita, newId, tg, tgFile, hasToken, webhookSecret, daftarSF };
