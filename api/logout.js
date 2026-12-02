const { clearCookie } = require('./_lib/auth');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Gunakan POST.' });
  clearCookie(res);
  return res.status(200).json({ admin: false });
};
