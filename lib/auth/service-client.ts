import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Returns a Supabase client using the service role key (server-side only).
 */
export function getServiceSupabaseClient(): SupabaseClient {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured')
  }
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

/** Reads the current role from the database. Users may have several role rows. */
export async function hasAdminRole(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'ADMIN')
    .limit(1)

  if (error) throw new Error(`Role lookup failed: ${error.message}`)
  return Boolean(data?.length)
}
