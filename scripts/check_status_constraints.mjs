import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../.env') })

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

async function testStatus(val) {
  const { data, error } = await supabase
    .from('creators')
    .insert({ full_name: '__TEST_CONSTRAINT__', status: val })
    .select('id, status')
    .single()

  if (error) {
    return { val, ok: false }
  }
  await supabase.from('creators').delete().eq('id', data.id)
  return { val, ok: true }
}

async function run() {
  const candidates = ['pending', 'approved', 'rejected', 'suspended', 'disabled', 'blocked', 'archived', 'deactivated', 'verified', 'draft']
  const results = []
  for (const c of candidates) {
    results.push(await testStatus(c))
  }
  console.log('Allowed creators.status values:', results.filter(r => r.ok).map(r => r.val))
}

run()
