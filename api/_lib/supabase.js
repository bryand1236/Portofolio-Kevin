const { createClient } = require('@supabase/supabase-js');

/**
 * Returns a configured Supabase admin client using environment variables.
 */
function getSupabaseClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
  }

  return createClient(url, key);
}

/**
 * Verifies the x-admin-secret header for write operations (POST, DELETE).
 */
function isAuthorized(req) {
  const adminSecret = process.env.ADMIN_SECRET;
  if (!adminSecret) return false;
  return req.headers['x-admin-secret'] === adminSecret;
}

/**
 * Shared Vercel serverless handler for CRUD on a Supabase table.
 * Supports GET (public), POST (admin), and DELETE (admin, via ?id=).
 */
async function handleResource(req, res, table, requiredFields) {
  let supabase;
  try {
    supabase = getSupabaseClient();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data);
  }

  if (req.method === 'POST') {
    if (!isAuthorized(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const body = req.body || {};
    const missing = requiredFields.filter((field) => !body[field]);
    if (missing.length > 0) {
      return res.status(400).json({ error: `Missing required fields: ${missing.join(', ')}` });
    }

    const { data, error } = await supabase.from(table).insert([body]).select().single();
    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json(data);
  }

  if (req.method === 'PATCH') {
    if (!isAuthorized(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const id = req.query?.id || req.body?.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing id parameter' });
    }

    const updates = { ...(req.body || {}) };
    delete updates.id;

    const { data, error } = await supabase
      .from(table)
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data);
  }

  if (req.method === 'DELETE') {
    if (!isAuthorized(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const id = req.query?.id || req.body?.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing id parameter' });
    }

    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ deleted: true, id });
  }

  res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE']);
  return res.status(405).json({ error: `Method ${req.method} not allowed` });
}

module.exports = { getSupabaseClient, isAuthorized, handleResource };
