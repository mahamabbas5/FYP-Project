// Supabase is used only for private tailor portfolio and shop-photo storage.
// Lazy initialization lets the API and tests start without storage credentials.
const { createClient } = require('@supabase/supabase-js');
let client;
function getClient() {
  if (!client) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
      throw new Error('Missing Supabase environment variables (SUPABASE_URL, SUPABASE_SECRET_KEY)');
    }
    client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
  }
  return client;
}
module.exports = { get storage() { return getClient().storage; } };
