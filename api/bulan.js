// Arsip data per bulan: satu file JSON privat per bulan di Vercel Blob (scorecard/bulan/YYYY-MM.json).
// Dibaca semua pengunjung, ditulis hanya oleh Admin yang login.
const { put, get } = require('@vercel/blob');
const { readSession, sameOrigin } = require('./_lib/auth');

const MAX_BYTES = 1024 * 1024;
const KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const pathOf = b => `scorecard/bulan/${b}.json`;

function validData(d) {
  return d && typeof d === 'object' && Array.isArray(d.sf) && Array.isArray(d.ds) && Array.isArray(d.fundamental);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const b = String((req.query && req.query.b) || '');
      if (!KEY.test(b)) return res.status(400).json({ error: 'Bulan tidak valid.' });
      const r = await get(pathOf(b), { access: 'private', useCache: false }).catch(() => null);
      if (!r || r.statusCode !== 200) return res.status(200).json({ bulan: b, data: null });
      const text = await new Response(r.stream).text();
      let j = null;
      try { j = JSON.parse(text); } catch (e) { j = null; }
      return res.status(200).json({ bulan: b, data: j && j.data ? j.data : null, at: j && j.at });
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak didukung.' });
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Asal permintaan tidak diizinkan.' });
    const s = readSession(req);
    if (!s) return res.status(401).json({ error: 'Perlu login sebagai Admin.' });

    const body = req.body || {};
    const b = String(body.bulan || '');
    if (!KEY.test(b)) return res.status(400).json({ error: 'Bulan tidak valid.' });
    if (!validData(body.data)) return res.status(400).json({ error: 'Format data tidak dikenali.' });
    const text = JSON.stringify({ data: body.data, at: new Date().toISOString(), byName: s.user });
    if (Buffer.byteLength(text) > MAX_BYTES) return res.status(413).json({ error: 'Data terlalu besar.' });
    await put(pathOf(b), text, {
      access: 'private',
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType: 'application/json',
      cacheControlMaxAge: 60,
    });
    return res.status(200).json({ ok: true, bulan: b });
  } catch (e) {
    return res.status(500).json({ error: 'Server gagal memproses arsip: ' + (e && e.message ? e.message : 'tidak diketahui') });
  }
};
