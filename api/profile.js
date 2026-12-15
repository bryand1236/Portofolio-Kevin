const { getSupabaseClient, isAuthorized } = require('./_lib/supabase');

const EMPTY_PROFILE = {
  id: 1,
  profile_img: null,
  languages: null,
  tools: null
};

module.exports = async function handler(req, res) {
  let supabase;
  try {
    supabase = getSupabaseClient();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const { data, error } = await supabase
      .from('profile_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      // Return empty defaults if table hasn't been created yet so public page doesn't break
      return res.status(200).json(EMPTY_PROFILE);
    }

    return res.status(200).json(data || EMPTY_PROFILE);
  }

  if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT') {
    if (!isAuthorized(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const body = req.body || {};
    const { data: existing } = await supabase
      .from('profile_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    const payload = {
      id: 1,
      profile_img: existing ? existing.profile_img : null,
      languages: existing ? existing.languages : null,
      tools: existing ? existing.tools : null,
      updated_at: new Date().toISOString()
    };

    if (Object.prototype.hasOwnProperty.call(body, 'profile_img')) {
      payload.profile_img = body.profile_img || null;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'languages')) {
      if (body.languages !== null && !Array.isArray(body.languages)) {
        return res.status(400).json({ error: 'languages must be an array or null' });
      }
      payload.languages = body.languages;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'tools')) {
      if (body.tools !== null && !Array.isArray(body.tools)) {
        return res.status(400).json({ error: 'tools must be an array or null' });
      }
      payload.tools = body.tools;
    }

    const { data, error } = await supabase
      .from('profile_settings')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data);
  }

  res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'PUT']);
  return res.status(405).json({ error: `Method ${req.method} not allowed` });
};
