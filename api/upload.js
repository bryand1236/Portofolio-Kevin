const { getSupabaseClient, isAuthorized } = require('./_lib/supabase');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);
const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024;

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { filename, contentType, data } = req.body || {};
  if (!filename || !data) {
    return res.status(400).json({ error: 'Missing filename or data' });
  }

  const normalizedType = (contentType || 'image/jpeg').toLowerCase().split(';')[0].trim();
  if (!ALLOWED_MIME_TYPES.has(normalizedType)) {
    return res.status(400).json({ error: 'Unsupported image type. Allowed: JPEG, PNG, WebP, GIF.' });
  }

  const base64 = data.includes(',') ? data.split(',')[1] : data;
  const buffer = Buffer.from(base64, 'base64');
  if (!buffer.length || buffer.length > MAX_UPLOAD_BYTES) {
    return res.status(400).json({ error: 'Image must be non-empty and under 3.5 MB.' });
  }

  let supabase;
  try {
    supabase = getSupabaseClient();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  const safeName = `${Date.now()}-${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

  const { error: uploadError } = await supabase.storage
    .from('portfolio-images')
    .upload(safeName, buffer, {
      contentType: normalizedType,
      upsert: false
    });

  if (uploadError) {
    return res.status(500).json({ error: uploadError.message });
  }

  const { data: urlData } = supabase.storage
    .from('portfolio-images')
    .getPublicUrl(safeName);

  return res.status(200).json({ url: urlData.publicUrl });
};
