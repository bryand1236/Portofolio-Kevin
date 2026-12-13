const { handleResource } = require('./_lib/supabase');

const CERT_FIELDS = ['title', 'issuer', 'ref', 'date', 'img'];

module.exports = async function handler(req, res) {
  return handleResource(req, res, 'certificates', ['title', 'issuer'], CERT_FIELDS);
};
