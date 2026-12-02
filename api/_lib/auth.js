// Sesi login Admin: cookie HttpOnly bertanda tangan HMAC. Kredensial hanya ada di environment variable Vercel.
const crypto = require('crypto');

const COOKIE = 'sl_admin';
const MAX_AGE = 12 * 60 * 60; // 12 jam
const SALT = 'scorecard-lombok-v2:';

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('SESSION_SECRET belum diatur di Vercel.');
  return s;
}

const b64 = (buf) => Buffer.from(buf).toString('base64url');
const hmac = (data) => crypto.createHmac('sha256', secret()).update(data).digest('base64url');

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function checkCredentials(username, password) {
  const u = process.env.ADMIN_USERNAME, h = process.env.ADMIN_PASSWORD_HASH;
  if (!u || !h) throw new Error('ADMIN_USERNAME / ADMIN_PASSWORD_HASH belum diatur di Vercel.');
  const hash = crypto.createHash('sha256').update(SALT + String(password || '')).digest('hex');
  // Bandingkan keduanya agar waktu respons tidak membocorkan mana yang salah.
  const okUser = safeEqual(String(username || '').trim(), u);
  const okPass = safeEqual(hash, h.toLowerCase());
  return okUser && okPass;
}

function issueCookie(res, username) {
  const payload = b64(JSON.stringify({ u: username, exp: Math.floor(Date.now() / 1000) + MAX_AGE }));
  const token = payload + '.' + hmac(payload);
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE}`);
}

function clearCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);
}

function readSession(req) {
  const raw = req.headers.cookie || '';
  const m = raw.split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  if (!m) return null;
  const token = m.slice(COOKIE.length + 1);
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  try {
    if (!safeEqual(sig, hmac(payload))) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    return { user: data.u };
  } catch (e) {
    return null;
  }
}

function sameOrigin(req) {
  // Tolak permintaan ubah data dari situs lain (lapisan tambahan di atas SameSite=Strict).
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch (e) { return false; }
}

module.exports = { checkCredentials, issueCookie, clearCookie, readSession, sameOrigin };
