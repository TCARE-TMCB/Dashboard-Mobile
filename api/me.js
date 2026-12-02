const { readSession } = require('./_lib/auth');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  let s = null;
  try { s = readSession(req); } catch (e) { s = null; }
  return res.status(200).json(s ? { admin: true, user: s.user } : { admin: false });
};
