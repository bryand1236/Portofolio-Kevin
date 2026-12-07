const { getSupabaseClient, isAuthorized } = require('./_lib/supabase');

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

  let supabase;
  try {
    supabase = getSupabaseClient();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  const base64 = data.includes(',') ? data.split(',')[1] : data;
  const buffer = Buffer.from(base64, 'base64');
  const safeName = `${Date.now()}-${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

  const { error: uploadError } = await supabase.storage
    .from('portfolio-images')
    .upload(safeName, buffer, {
      contentType: contentType || 'image/jpeg',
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
