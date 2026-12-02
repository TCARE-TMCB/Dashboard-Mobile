// Data dashboard bersama: dibaca semua pengunjung, diubah hanya oleh Admin yang login.
// Disimpan sebagai satu file JSON privat di Vercel Blob (BLOB_READ_WRITE_TOKEN).
const { put, get } = require('@vercel/blob');
const { readSession, sameOrigin } = require('./_lib/auth');

const PATH = 'scorecard/current.json';
const MAX_BYTES = 1024 * 1024;
const MAX_LOG = 30;

async function readStore() {
  const r = await get(PATH, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return { data: null, meta: null, riwayat: [] };
  const text = await new Response(r.stream).text();
  try {
    const j = JSON.parse(text);
    return { data: j.data || null, meta: j.meta || null, riwayat: Array.isArray(j.riwayat) ? j.riwayat : [] };
  } catch (e) {
    return { data: null, meta: null, riwayat: [] };
  }
}

async function writeStore(doc) {
  await put(PATH, JSON.stringify(doc), {
    access: 'private',
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: 'application/json',
    cacheControlMaxAge: 60,
  });
}

function validData(d) {
  return d && typeof d === 'object' && Array.isArray(d.sf) && Array.isArray(d.ds) && Array.isArray(d.fundamental);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      return res.status(200).json(await readStore());
    }

    if (req.method !== 'POST' && req.method !== 'DELETE') return res.status(405).json({ error: 'Metode tidak didukung.' });
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Asal permintaan tidak diizinkan.' });
    const s = readSession(req);
    if (!s) return res.status(401).json({ error: 'Perlu login sebagai Admin.' });

    const cur = await readStore();
    const at = new Date().toISOString();

    if (req.method === 'DELETE') {
      const entry = { at, byName: s.user, aksi: 'Kembali ke data bawaan' };
      const doc = { data: null, meta: null, riwayat: [entry, ...cur.riwayat].slice(0, MAX_LOG) };
      await writeStore(doc);
      return res.status(200).json(doc);
    }

    const body = req.body || {};
    if (!validData(body.data)) return res.status(400).json({ error: 'Format data tidak dikenali.' });
    const size = Buffer.byteLength(JSON.stringify(body.data));
    if (size > MAX_BYTES) return res.status(413).json({ error: 'Data terlalu besar.' });
    const aksi = String(body.aksi || 'Perubahan data').slice(0, 160);
    const meta = { at, byName: s.user, aksi };
    const doc = { data: body.data, meta, riwayat: [{ at, byName: s.user, aksi }, ...cur.riwayat].slice(0, MAX_LOG) };
    await writeStore(doc);
    return res.status(200).json({ meta, riwayat: doc.riwayat });
  } catch (e) {
    return res.status(500).json({ error: 'Server gagal memproses data: ' + (e && e.message ? e.message : 'tidak diketahui') });
  }
};
