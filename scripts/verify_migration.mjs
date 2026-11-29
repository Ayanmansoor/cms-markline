import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../.env') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_KEY

const supabase = createClient(supabaseUrl, supabaseKey)

async function verify() {
  console.log("=== VERIFYING MIGRATED HOMEBANNER RECORDS ===")
  const { data, error, count } = await supabase
    .from('HomeBanner')
    .select('id, name, slug, isEnable, isMobile, collection_id, is_promotion, Is_multiple', { count: 'exact' })
    .order('created_at', { ascending: false })
    .limit(10)

  if (error) {
    console.error("Verification error:", error)
  } else {
    console.log(`Total HomeBanner rows: ${count}`)
    console.log("Recent 5 rows in HomeBanner:")
    console.table(data.slice(0, 5))
  }
}

verify()
