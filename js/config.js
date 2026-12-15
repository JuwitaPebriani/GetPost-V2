// Sambungan ke Supabase. Isi KUNCI di bawah dengan Publishable key milikmu:
// Supabase > Project Settings > API Keys > Publishable key > klik Copy.
// JANGAN pernah menempel Secret key / service_role di sini.
const SUPABASE_URL = 'https://pziyfhmnekmwgrlvljsv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_gn5MxRqoXwZUeBTI8eY_dQ_2dpU5YpA';

const db = (typeof supabase !== 'undefined' && !SUPABASE_KEY.startsWith('TEMPEL'))
  ? supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;   // null = kunci belum diisi
