import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_KEY

// .env.local 을 아직 만들지 않았으면 null
export const supabase =
  url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null
