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

function generateSlug(name) {
  if (!name) return null
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

async function migrate() {
  console.log("==================================================")
  console.log("Starting Migration: collectionBanner -> HomeBanner")
  console.log("==================================================")

  // 1. Fetch from collectionBanner
  const { data: sourceBanners, error: fetchError } = await supabase
    .from('collectionBanner')
    .select('*')

  if (fetchError) {
    console.error("Failed to fetch collection banners:", fetchError.message)
    process.exit(1)
  }

  if (!sourceBanners || sourceBanners.length === 0) {
    console.log("No records found in collectionBanner. Nothing to migrate.")
    return
  }

  console.log(`Found ${sourceBanners.length} records in collectionBanner.`)

  // 2. Map records with isEnable: false
  // Note: home_promotional in collectionBanner maps to is_promotion in HomeBanner
  const recordsToInsert = sourceBanners.map(item => {
    return {
      name: item.name,
      image_url: item.image_url || null,
      url: item.url || null,
      slug: generateSlug(item.name),
      isMobile: item.isMobile === true,
      isEnable: false, // Explicitly set to false per requirement
      collection_id: item.collection_id ? parseInt(item.collection_id.toString(), 10) : null,
      is_promotion: item.home_promotional === true || item.is_promotion === true,
      Is_multiple: item.Is_multiple || item.is_multiple || 'SINGLE'
    }
  })

  console.log("\nPreview of first record to be inserted:")
  console.log(JSON.stringify(recordsToInsert[0], null, 2))

  // 3. Insert into HomeBanner
  const { data: insertedData, error: insertError } = await supabase
    .from('HomeBanner')
    .insert(recordsToInsert)
    .select()

  if (insertError) {
    console.error("\nError inserting into HomeBanner:", insertError.message)
    process.exit(1)
  }

  console.log(`\n Successfully migrated ${insertedData?.length || recordsToInsert.length} banners into HomeBanner!`)
  console.log(`All migrated records have isEnable = false.`)
  console.log("==================================================")
}

migrate().catch(err => {
  console.error("Migration failed:", err)
  process.exit(1)
})
