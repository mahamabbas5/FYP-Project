// Supabase is used ONLY for private image storage (tailor portfolio + shop photos).
// The client is created lazily so the server (and the test-suite) can start
// without Supabase credentials; only photo endpoints need them.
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

module.exports = {
  get storage() {
    return getClient().storage;
  },
};
