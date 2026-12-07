const { handleResource } = require('./_lib/supabase');

module.exports = async function handler(req, res) {
  return handleResource(req, res, 'certificates', ['title', 'issuer']);
};
