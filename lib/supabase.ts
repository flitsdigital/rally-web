import { createClient } from "@supabase/supabase-js";

// Dunne client boven Supabase. Anon key + RLS = de beveiliging (geen eigen backend).
// detectSessionInUrl: true → nodig om de Google-redirect (tokens in de URL-hash) te lezen.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);
