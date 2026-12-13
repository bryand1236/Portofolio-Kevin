const { isAuthorized } = require('./_lib/supabase');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Invalid admin secret' });
  }

  return res.status(200).json({ ok: true });
};
