// Webhook bot Telegram: SF mengirim foto branding outlet.
// Alur: /start (daftar: pilih kabupaten -> pilih nama -> menunggu persetujuan Admin)
//       /upload -> kategori -> ID outlet -> nama outlet -> foto (1-5) -> catatan -> tersimpan
const crypto = require('crypto');
const B = require('./_lib/branding');

const MAX_FOTO = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const sfPath = (id) => `branding/sf/${id}.json`;
const sesiPath = (id) => `branding/sesi/${id}.json`;

const send = (chat, text, kb) => B.tg('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true, ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}) });
const rows = (btns, n) => { const r = []; for (let i = 0; i < btns.length; i += n) r.push(btns.slice(i, i + n)); return r; };
const katKeyboard = () => [...rows(B.KATEGORI.map((k, i) => ({ text: `${i + 1}. ${k.label}`, callback_data: 'k:' + k.id })), 2), [{ text: '✖ Batal', callback_data: 'batal' }]];

function ringkas(s) {
  return [
    s.kategori ? `Kategori: <b>${esc(B.katLabel(s.kategori))}</b>` : '',
    s.outletId ? `ID outlet: <b>${esc(s.outletId)}</b>` : '',
    s.outletNama ? `Nama outlet: <b>${esc(s.outletNama)}</b>` : '',
    s.foto && s.foto.length ? `Foto: <b>${s.foto.length}</b>` : '',
  ].filter(Boolean).join('\n');
}

async function mulaiUpload(chat, reg, keep) {
  const sesi = { step: 'kategori', foto: [], bulan: B.bulanNow(), ...(keep || {}) };
  await B.writeJson(sesiPath(reg.tgId), sesi);
  await send(chat, (keep && keep.outletId ? `Outlet: <b>${esc(keep.outletNama)}</b> (${esc(keep.outletId)})\n\n` : '') + '📷 <b>Pilih kategori branding</b> yang akan difoto:', katKeyboard());
}

async function batal(chat, tgId, sesi) {
  if (sesi && sesi.foto && sesi.foto.length) await B.remove(sesi.foto);
  await B.remove(sesiPath(tgId));
  await send(chat, 'Dibatalkan. Ketik /upload untuk mulai lagi.');
}

async function simpan(chat, reg, sesi) {
  const rec = {
    id: sesi.recId, tgId: reg.tgId, sf: reg.sf, kabupaten: reg.kabupaten,
    kategori: sesi.kategori, outletId: sesi.outletId, outletNama: sesi.outletNama,
    catatan: sesi.catatan || '', foto: sesi.foto, at: new Date().toISOString(),
  };
  await B.writeJson(`branding/rec/${sesi.bulan}/${rec.id}.json`, rec);
  await B.remove(sesiPath(reg.tgId));
  await send(chat, `✅ <b>Tersimpan</b>\n${ringkas(sesi)}${rec.catatan ? `\nCatatan: ${esc(rec.catatan)}` : ''}\n\nLanjut foto apa?`, [
    [{ text: '📷 Kategori lain, outlet sama', callback_data: 'lagi' }],
    [{ text: '🏪 Outlet baru', callback_data: 'baru' }],
  ]);
}

async function handleRegistrasi(chat, from, data, reg) {
  const { kabupaten, sf } = await B.daftarSF();
  if (!sf.length) return send(chat, 'Daftar SF belum tersedia. Hubungi Admin Scorecard Lombok.');
  if (data && data.startsWith('rk:')) {
    const kab = kabupaten[+data.slice(3)];
    const names = sf.filter((s) => s.kabupaten === kab);
    if (!names.length) return send(chat, 'Tidak ada SF di kabupaten ini.');
    return send(chat, `<b>${esc(kab)}</b>\nPilih nama Anda:`, [...rows(names.map((s) => ({ text: s.nama, callback_data: `rn:${sf.indexOf(s)}` })), 2), [{ text: '« Kembali', callback_data: 'rkab' }]]);
  }
  if (data && data.startsWith('rn:')) {
    const s = sf[+data.slice(3)];
    if (!s) return send(chat, 'Nama tidak ditemukan, silakan ulangi /start.');
    const r = {
      tgId: String(from.id), nama: [from.first_name, from.last_name].filter(Boolean).join(' '),
      username: from.username || '', sf: s.nama, kabupaten: s.kabupaten, status: 'pending', at: new Date().toISOString(),
    };
    await B.writeJson(sfPath(r.tgId), r);
    return send(chat, `Terima kasih, <b>${esc(s.nama)}</b> (${esc(s.kabupaten)}).\n\n⏳ Pendaftaran menunggu persetujuan Admin. Anda akan diberi tahu di sini setelah disetujui.`);
  }
  // pilih kabupaten
  return send(chat, '👋 Selamat datang di <b>Bot Branding Outlet Scorecard Lombok</b>.\n\nUntuk mendaftar, pilih kabupaten Anda:', rows(kabupaten.map((k, i) => ({ text: k, callback_data: 'rk:' + i })), 2));
}

async function proses(update) {
  const msg = update.message || (update.callback_query && update.callback_query.message);
  const from = update.message ? update.message.from : update.callback_query && update.callback_query.from;
  if (!msg || !from || !msg.chat || msg.chat.type !== 'private') return;
  const chat = msg.chat.id, tgId = String(from.id);
  const cb = update.callback_query;
  const data = cb ? String(cb.data || '') : '';
  if (cb) {
    B.tg('answerCallbackQuery', { callback_query_id: cb.id }).catch(() => {});
    // hilangkan tombol dari pesan yang sudah dijawab
    B.tg('editMessageReplyMarkup', { chat_id: chat, message_id: msg.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
  }
  const text = update.message && typeof update.message.text === 'string' ? update.message.text.trim() : '';
  const cmd = text.startsWith('/') ? text.split(/[\s@]/)[0].toLowerCase() : '';

  const reg = await B.readJson(sfPath(tgId));
  // ---- belum terdaftar / belum disetujui
  if (!reg || data === 'rkab' || data.startsWith('rk:') || data.startsWith('rn:')) {
    if (reg && reg.status === 'approved') return send(chat, `Anda sudah terdaftar sebagai <b>${esc(reg.sf)}</b>. Ketik /upload untuk mengirim foto.`);
    if (reg && reg.status === 'pending' && !data.startsWith('r')) return send(chat, '⏳ Pendaftaran Anda masih menunggu persetujuan Admin.');
    return handleRegistrasi(chat, from, data === 'rkab' ? '' : data, reg);
  }
  if (reg.status === 'pending') return send(chat, `⏳ Pendaftaran sebagai <b>${esc(reg.sf)}</b> masih menunggu persetujuan Admin.`);
  if (reg.status !== 'approved') return send(chat, 'Pendaftaran Anda tidak disetujui. Hubungi Admin Scorecard Lombok.');

  let sesi = await B.readJson(sesiPath(tgId));

  // ---- perintah
  if (cmd === '/start' || cmd === '/help') {
    return send(chat, `Halo <b>${esc(reg.sf)}</b> (${esc(reg.kabupaten)}) 👋\n\n/upload – kirim foto branding outlet\n/status – jumlah kiriman Anda bulan ini\n/batal – batalkan kiriman yang sedang diisi`);
  }
  if (cmd === '/batal' || data === 'batal') return batal(chat, tgId, sesi);
  if (cmd === '/upload' || data === 'baru') {
    if (sesi && sesi.foto && sesi.foto.length) await B.remove(sesi.foto);
    return mulaiUpload(chat, reg);
  }
  if (data === 'lagi') {
    const last = await B.readJson(`branding/sesi/${tgId}.last.json`);
    return mulaiUpload(chat, reg, last ? { outletId: last.outletId, outletNama: last.outletNama } : null);
  }
  if (cmd === '/status') {
    const blobs = await B.listAll(`branding/rec/${B.bulanNow()}/`);
    const mine = (await Promise.all(blobs.map((b) => B.readJson(b.pathname)))).filter((r) => r && r.tgId === tgId);
    const per = {};
    mine.forEach((r) => { per[r.kategori] = (per[r.kategori] || 0) + 1; });
    const lines = Object.entries(per).map(([k, n]) => `• ${esc(B.katLabel(k))}: ${n}`).join('\n');
    return send(chat, `📊 Kiriman Anda bulan ini: <b>${mine.length}</b>${lines ? '\n' + lines : ''}`);
  }
  if (!sesi) {
    if (update.message && (update.message.photo || update.message.document)) return send(chat, 'Ketik /upload dulu, lalu pilih kategori sebelum mengirim foto.');
    return send(chat, 'Ketik /upload untuk mengirim foto branding outlet.');
  }

  // ---- langkah-langkah
  if (sesi.step === 'kategori') {
    if (!data.startsWith('k:')) return send(chat, 'Pilih kategori dengan menekan salah satu tombol:', katKeyboard());
    const k = data.slice(2);
    if (!B.KATEGORI.some((x) => x.id === k)) return send(chat, 'Kategori tidak dikenal.', katKeyboard());
    sesi.kategori = k;
    sesi.recId = B.newId();
    if (sesi.outletId && sesi.outletNama) {
      sesi.step = 'foto';
      await B.writeJson(sesiPath(tgId), sesi);
      return send(chat, `${ringkas(sesi)}\n\n📷 Kirim foto <b>${esc(B.katLabel(k))}</b> (maksimal ${MAX_FOTO}).`);
    }
    sesi.step = 'outletId';
    await B.writeJson(sesiPath(tgId), sesi);
    return send(chat, `Kategori: <b>${esc(B.katLabel(k))}</b>\n\n🔢 Ketik <b>ID outlet Digipos</b>:`);
  }
  if (sesi.step === 'outletId') {
    if (!/^[0-9A-Za-z.\-]{3,30}$/.test(text) || cmd) return send(chat, 'ID outlet tidak valid. Ketik ID outlet Digipos (angka/huruf, 3–30 karakter):');
    sesi.outletId = text;
    sesi.step = 'outletNama';
    await B.writeJson(sesiPath(tgId), sesi);
    return send(chat, `ID outlet: <b>${esc(text)}</b>\n\n🏪 Ketik <b>nama outlet</b>:`);
  }
  if (sesi.step === 'outletNama') {
    if (!text || cmd || text.length > 80) return send(chat, 'Ketik nama outlet (maksimal 80 karakter):');
    sesi.outletNama = text;
    sesi.step = 'foto';
    await B.writeJson(sesiPath(tgId), sesi);
    return send(chat, `${ringkas(sesi)}\n\n📷 Kirim foto <b>${esc(B.katLabel(sesi.kategori))}</b> (maksimal ${MAX_FOTO}).`);
  }
  if (sesi.step === 'foto') {
    const m = update.message;
    if (data === 'fotook') {
      if (!sesi.foto.length) return send(chat, 'Belum ada foto. Kirim minimal 1 foto.');
      sesi.step = 'catatan';
      await B.writeJson(sesiPath(tgId), sesi);
      return send(chat, '📝 Ketik <b>catatan / keterangan</b> (misal kondisi branding), atau tekan Lewati:', [[{ text: 'Lewati ➜', callback_data: 'skip' }]]);
    }
    let fileId = null;
    if (m && Array.isArray(m.photo) && m.photo.length) fileId = m.photo[m.photo.length - 1].file_id;
    else if (m && m.document && /^image\/(jpeg|png|webp)$/.test(m.document.mime_type || '')) fileId = m.document.file_id;
    if (!fileId) return send(chat, `Kirim foto ${esc(B.katLabel(sesi.kategori))}.` + (sesi.foto.length ? ' Atau tekan Selesai.' : ''), sesi.foto.length ? [[{ text: '✅ Selesai kirim foto', callback_data: 'fotook' }]] : null);
    if (sesi.foto.length >= MAX_FOTO) return send(chat, `Maksimal ${MAX_FOTO} foto per kiriman.`, [[{ text: '✅ Selesai kirim foto', callback_data: 'fotook' }]]);
    const buf = await B.tgFile(fileId);
    if (buf.length > MAX_BYTES) return send(chat, 'Ukuran foto terlalu besar (maksimal 10 MB).');
    const path = `branding/foto/${sesi.bulan}/${sesi.recId}_${sesi.foto.length + 1}.jpg`;
    await B.put(path, buf, { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'image/jpeg' });
    sesi.foto.push(path);
    await B.writeJson(sesiPath(tgId), sesi);
    return send(chat, `Foto ${sesi.foto.length} diterima.` + (sesi.foto.length < MAX_FOTO ? ' Kirim foto lain atau tekan Selesai.' : ''), [[{ text: '✅ Selesai kirim foto', callback_data: 'fotook' }]]);
  }
  if (sesi.step === 'catatan') {
    if (data !== 'skip') {
      if (!text || cmd) return send(chat, 'Ketik catatan, atau tekan Lewati:', [[{ text: 'Lewati ➜', callback_data: 'skip' }]]);
      sesi.catatan = text.slice(0, 500);
    }
    await B.writeJson(`branding/sesi/${tgId}.last.json`, { outletId: sesi.outletId, outletNama: sesi.outletNama });
    return simpan(chat, reg, sesi);
  }
  return send(chat, 'Ketik /upload untuk mulai lagi.');
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak didukung.' });
  let secret = '';
  try { secret = B.webhookSecret(); } catch (e) { return res.status(503).json({ error: 'Bot belum dikonfigurasi.' }); }
  const got = String(req.headers['x-telegram-bot-api-secret-token'] || '');
  if (got.length !== secret.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(secret))) return res.status(401).json({ error: 'Tidak diizinkan.' });
  const update = req.body || {};
  try {
    await proses(update);
  } catch (e) {
    const chat = (update.message && update.message.chat.id) || (update.callback_query && update.callback_query.message && update.callback_query.message.chat.id);
    if (chat) await send(chat, '⚠️ Terjadi gangguan saat menyimpan. Silakan coba lagi sebentar lagi.').catch(() => {});
    console.error('telegram', e && e.message);
  }
  // Selalu 200 agar Telegram tidak mengulang kiriman yang sama.
  return res.status(200).json({ ok: true });
};
