const { handleResource } = require('./_lib/supabase');

const PROJECT_FIELDS = ['cat', 'cat_label', 'title', 'subtitle', 'desc', 'img'];

module.exports = async function handler(req, res) {
  return handleResource(req, res, 'projects', ['title', 'desc', 'cat'], PROJECT_FIELDS);
};
