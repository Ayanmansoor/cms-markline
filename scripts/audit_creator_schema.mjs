import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../.env') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_KEY

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials in .env")
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseKey)

async function inspectTable(tableName) {
  try {
    const { data, error } = await supabase.from(tableName).select('*').limit(1)
    if (error) {
      return { table: tableName, exists: false, error: error.message }
    }
    const sample = data?.[0] || null
    return { table: tableName, exists: true, columns: sample ? Object.keys(sample) : "empty table" }
  } catch (err) {
    return { table: tableName, exists: false, error: err.message }
  }
}

async function runAudit() {
  console.log("=== PHASE 1 & 2 AUDIT: INSPECTING SUPABASE DATABASE TABLES ===")
  const tables = [
    'creators',
    'creator_product_assignments',
    'creator_referral_links',
    'creator_referral_clicks',
    'creator_order_attributions',
    'creator_commissions',
    'product',
    'product_variants',
    'orders',
    'order_items'
  ]

  for (const t of tables) {
    const res = await inspectTable(t)
    console.log(`\nTable: [${res.table}]`)
    if (res.exists) {
      console.log(`- Exists: YES`)
      console.log(`- Columns:`, res.columns)
    } else {
      console.log(`- Exists: NO or Error:`, res.error)
    }
  }
}

runAudit()
