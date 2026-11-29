import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../.env') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_KEY

const supabase = createClient(supabaseUrl, supabaseKey)

async function checkColumns() {
  const { data, error } = await supabase.from('HomeBanner').select('*').limit(1)
  if (error) {
    console.error("Error fetching HomeBanner:", error)
  } else {
    console.log("HomeBanner row sample:", data)
    if (data && data[0]) {
      console.log("HomeBanner existing keys:", Object.keys(data[0]))
    }
  }
}

checkColumns()
