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

async function inspect() {
  console.log("=== INSPECTING BANNERS TABLES ===")

  // 1. collectionBanner
  const { data: collectionBanners, error: cbError, count: cbCount } = await supabase
    .from('collectionBanner')
    .select('*', { count: 'exact' })

  if (cbError) {
    console.error("Error querying collectionBanner:", cbError.message)
  } else {
    console.log(`\n[collectionBanner Table]`)
    console.log(`Total rows: ${collectionBanners?.length || 0}`)
    if (collectionBanners && collectionBanners.length > 0) {
      console.log("Columns found:", Object.keys(collectionBanners[0]))
      console.log("Sample row (First):", JSON.stringify(collectionBanners[0], null, 2))
      if (collectionBanners.length > 1) {
        console.log("Sample row (Second):", JSON.stringify(collectionBanners[1], null, 2))
      }
    } else {
      console.log("Table is empty.")
    }
  }

  // 2. HomeBanner
  const { data: homeBanners, error: hbError, count: hbCount } = await supabase
    .from('HomeBanner')
    .select('*', { count: 'exact' })

  if (hbError) {
    console.error("Error querying HomeBanner:", hbError.message)
  } else {
    console.log(`\n[HomeBanner Table]`)
    console.log(`Total rows: ${homeBanners?.length || 0}`)
    if (homeBanners && homeBanners.length > 0) {
      console.log("Columns found:", Object.keys(homeBanners[0]))
      console.log("Sample row (First):", JSON.stringify(homeBanners[0], null, 2))
      if (homeBanners.length > 1) {
        console.log("Sample row (Second):", JSON.stringify(homeBanners[1], null, 2))
      }
    } else {
      console.log("Table is empty.")
    }
  }
}

inspect().catch(err => {
  console.error("Script exception:", err)
})

