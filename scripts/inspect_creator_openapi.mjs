import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../.env') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY

const targetTables = [
  'creators',
  'creator_product_assignments',
  'creator_referral_links',
  'creator_referral_clicks',
  'creator_order_attributions',
  'creator_commissions',
]

async function fetchSchema() {
  const res = await fetch(`${supabaseUrl}/rest/v1/`, {
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
    },
  })
  const spec = await res.json()
  const definitions = spec.definitions || {}
  for (const t of targetTables) {
    console.log(`\n=== TABLE: ${t} ===`)
    const def = definitions[t]
    if (!def) {
      console.log('Not found in OpenAPI definitions')
      continue
    }
    console.log('Required:', def.required || [])
    for (const [col, meta] of Object.entries(def.properties || {})) {
      console.log(`  - ${col}: ${meta.format || meta.type}${meta.description ? ` (${meta.description.replace(/\n/g, ' ')})` : ''}`)
    }
  }
}

fetchSchema().catch(console.error)

