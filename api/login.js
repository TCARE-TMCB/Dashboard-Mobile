const { checkCredentials, issueCookie, sameOrigin } = require('./_lib/auth');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Gunakan POST.' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Asal permintaan tidak diizinkan.' });
  const { username, password } = req.body || {};
  let ok = false;
  try {
    ok = checkCredentials(username, password);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
  if (!ok) {
    await new Promise((r) => setTimeout(r, 600)); // perlambat tebakan password
    return res.status(401).json({ error: 'Username atau password salah.' });
  }
  issueCookie(res, String(username).trim());
  return res.status(200).json({ admin: true, user: String(username).trim() });
};
