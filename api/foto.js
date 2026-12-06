// Foto coaching: dilihat semua pengunjung, diunggah/dihapus hanya oleh Admin. Disimpan privat di Vercel Blob.
const { put, get, del } = require('@vercel/blob');
const { readSession, sameOrigin } = require('./_lib/auth');

const MAX_BYTES = 2 * 1024 * 1024;
const okId = (id) => /^[a-z0-9]{6,40}$/.test(String(id || ''));
const pathOf = (id) => `coaching/${id}.jpg`;

module.exports = async (req, res) => {
  const id = (req.query && req.query.id) || (req.body && req.body.id);
  try {
    if (req.method === 'GET') {
      if (!okId(id)) return res.status(400).json({ error: 'ID foto tidak valid.' });
      const r = await get(pathOf(id), { access: 'private' });
      if (!r || r.statusCode !== 200) return res.status(404).json({ error: 'Foto tidak ditemukan.' });
      const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'private, max-age=604800, immutable');
      res.setHeader('Content-Length', String(buf.length));
      return res.status(200).send(buf);
    }

    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST' && req.method !== 'DELETE') return res.status(405).json({ error: 'Metode tidak didukung.' });
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Asal permintaan tidak diizinkan.' });
    if (!readSession(req)) return res.status(401).json({ error: 'Perlu login sebagai Admin.' });
    if (!okId(id)) return res.status(400).json({ error: 'ID foto tidak valid.' });

    if (req.method === 'DELETE') {
      try { await del(pathOf(id)); } catch (e) { /* sudah tidak ada */ }
      return res.status(200).json({ ok: true });
    }

    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String((req.body && req.body.data) || ''));
    if (!m) return res.status(400).json({ error: 'Format foto tidak dikenali.' });
    const buf = Buffer.from(m[2], 'base64');
    if (!buf.length || buf.length > MAX_BYTES) return res.status(413).json({ error: 'Ukuran foto terlalu besar.' });
    await put(pathOf(id), buf, { access: 'private', allowOverwrite: false, addRandomSuffix: false, contentType: 'image/jpeg' });
    return res.status(200).json({ ok: true, id });
  } catch (e) {
    return res.status(500).json({ error: 'Server gagal memproses foto: ' + (e && e.message ? e.message : 'tidak diketahui') });
  }
};
