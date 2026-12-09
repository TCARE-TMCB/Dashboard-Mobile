// Data foto branding outlet untuk dashboard.
// GET  ?bulan=YYYY-MM        -> rekaman bulan itu (semua pengunjung); + pendaftaran SF & status bot (Admin)
// GET  ?foto=<path>          -> file foto (semua pengunjung)
// POST {aksi,...}            -> Admin: setujui / tolak / hapus-sf / hapus (rekaman) / webhook
const B = require('./_lib/branding');
const { readSession, sameOrigin } = require('./_lib/auth');

const BULAN = /^\d{4}-(0[1-9]|1[0-2])$/;
const FOTO = /^branding\/foto\/\d{4}-\d{2}\/[a-z0-9]+_\d{1,2}\.jpg$/;
const TGID = /^\d{3,20}$/;

async function rekaman(bulan) {
  const prefix = `branding/rec/${bulan}/`;
  const blobs = await B.listAll(prefix);
  const idxPath = `branding/idx/${bulan}.json`;
  const idx = (await B.readJson(idxPath)) || { recs: {} };
  const have = new Set(blobs.map((b) => b.pathname));
  let changed = false;
  for (const p of Object.keys(idx.recs)) if (!have.has(p)) { delete idx.recs[p]; changed = true; }
  const missing = blobs.map((b) => b.pathname).filter((p) => !idx.recs[p]);
  for (let i = 0; i < missing.length; i += 25) {
    const part = missing.slice(i, i + 25);
    const got = await Promise.all(part.map((p) => B.readJson(p)));
    got.forEach((r, j) => { if (r) { idx.recs[part[j]] = r; changed = true; } });
  }
  if (changed) await B.writeJson(idxPath, idx).catch(() => {});
  return Object.values(idx.recs).map(({ tgId, ...r }) => r).sort((a, b) => (a.at < b.at ? 1 : -1));
}

async function pendaftaran() {
  const blobs = await B.listAll('branding/sf/');
  const regs = await Promise.all(blobs.map((b) => B.readJson(b.pathname)));
  return regs.filter(Boolean).sort((a, b) => (a.status === b.status ? a.sf.localeCompare(b.sf) : a.status === 'pending' ? -1 : 1));
}

async function statusBot(host) {
  if (!B.hasToken()) return { token: false };
  try {
    const [me, wh] = await Promise.all([B.tg('getMe'), B.tg('getWebhookInfo')]);
    const want = `https://${host}/api/telegram`;
    return { token: true, username: me.username, webhook: wh.url === want, webhookUrl: wh.url || '', pending: wh.pending_update_count || 0, lastError: wh.last_error_message || '' };
  } catch (e) {
    return { token: true, error: e.message };
  }
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const q = req.query || {};
      if (q.foto) {
        const p = String(q.foto);
        if (!FOTO.test(p)) return res.status(400).json({ error: 'Path foto tidak valid.' });
        const r = await B.get(p, { access: 'private' });
        if (!r || r.statusCode !== 200) return res.status(404).json({ error: 'Foto tidak ditemukan.' });
        const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'private, max-age=604800, immutable');
        return res.status(200).send(buf);
      }
      res.setHeader('Cache-Control', 'no-store');
      const bulan = String(q.bulan || B.bulanNow());
      if (!BULAN.test(bulan)) return res.status(400).json({ error: 'Bulan tidak valid.' });
      const out = { bulan, kategori: B.KATEGORI, records: await rekaman(bulan) };
      if (readSession(req)) {
        out.sf = await pendaftaran();
        out.bot = await statusBot(req.headers.host);
      }
      return res.status(200).json(out);
    }

    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak didukung.' });
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Asal permintaan tidak diizinkan.' });
    if (!readSession(req)) return res.status(401).json({ error: 'Perlu login sebagai Admin.' });
    const b = req.body || {};

    if (b.aksi === 'webhook') {
      if (!B.hasToken()) return res.status(400).json({ error: 'TELEGRAM_BOT_TOKEN belum diatur di Vercel.' });
      await B.tg('setWebhook', { url: `https://${req.headers.host}/api/telegram`, secret_token: B.webhookSecret(), max_connections: 1, allowed_updates: ['message', 'callback_query'], drop_pending_updates: false });
      await B.tg('setMyCommands', { commands: [
        { command: 'upload', description: 'Kirim foto branding outlet' },
        { command: 'status', description: 'Jumlah kiriman saya bulan ini' },
        { command: 'batal', description: 'Batalkan kiriman yang sedang diisi' },
        { command: 'start', description: 'Daftar / bantuan' },
      ] });
      return res.status(200).json({ ok: true, bot: await statusBot(req.headers.host) });
    }

    if (['setujui', 'tolak', 'hapus-sf'].includes(b.aksi)) {
      const id = String(b.tgId || '');
      if (!TGID.test(id)) return res.status(400).json({ error: 'ID Telegram tidak valid.' });
      const path = `branding/sf/${id}.json`;
      const reg = await B.readJson(path);
      if (!reg) return res.status(404).json({ error: 'Pendaftaran tidak ditemukan.' });
      if (b.aksi === 'hapus-sf') {
        await B.remove([path, `branding/sesi/${id}.json`]);
      } else {
        reg.status = b.aksi === 'setujui' ? 'approved' : 'rejected';
        reg.diputus = new Date().toISOString();
        await B.writeJson(path, reg);
        const msg = reg.status === 'approved'
          ? `✅ Pendaftaran sebagai <b>${String(reg.sf).replace(/[&<>]/g, "")}</b> disetujui.\nKetik /upload untuk mengirim foto branding outlet.`
          : 'Pendaftaran Anda tidak disetujui. Hubungi Admin Scorecard Lombok.';
        if (B.hasToken()) await B.tg('sendMessage', { chat_id: id, text: msg, parse_mode: 'HTML' }).catch(() => {});
      }
      return res.status(200).json({ ok: true, sf: await pendaftaran() });
    }

    if (b.aksi === 'hapus') {
      const bulan = String(b.bulan || ''), id = String(b.id || '');
      if (!BULAN.test(bulan) || !/^[a-z0-9]{8,40}$/.test(id)) return res.status(400).json({ error: 'Data tidak valid.' });
      const path = `branding/rec/${bulan}/${id}.json`;
      const rec = await B.readJson(path);
      if (!rec) return res.status(404).json({ error: 'Kiriman tidak ditemukan.' });
      await B.remove([path, ...(rec.foto || []).filter((p) => FOTO.test(p))]);
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Aksi tidak dikenal.' });
  } catch (e) {
    return res.status(500).json({ error: 'Server gagal memproses: ' + (e && e.message ? e.message : 'tidak diketahui') });
  }
};
