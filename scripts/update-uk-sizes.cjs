const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

// Load environment variables from .env
const envPath = path.join(__dirname, '..', '.env');
const env = fs.readFileSync(envPath, 'utf8');
let url = '', key = '';
for (let line of env.split('\n')) {
  line = line.trim();
  if (line.startsWith('NEXT_PUBLIC_SUPABASE_URL=')) {
    url = line.split('=')[1].trim().replace(/['"]/g, '');
  }
  if (line.startsWith('SUPABASE_SERVICE_ROLE_KEY=')) {
    key = line.split('=')[1].trim().replace(/['"]/g, '');
  }
}

if (!url || !key) {
  console.error('Missing Supabase credentials in .env');
  process.exit(1);
}

const supabase = createClient(url, key);

// Sizing shift:
// UK sizes shift down by 2 (e.g. 5 -> 3, 6 -> 4, ..., 11 -> 9)
// Counting starts from 3 to 9 in UK size
function convertSize(oldSize, unit) {
  const num = parseInt(oldSize);
  if (isNaN(num)) return oldSize;

  if (unit === 'UK') {
    if (num >= 5 && num <= 11) {
      return String(num - 2);
    }
    return String(num);
  }

  // EU sizes stay as 35-41
  return String(num);
}

async function updateSizesInDatabase() {
  console.log('Fetching variants from Supabase...');
  const { data: variants, error } = await supabase
    .from('product_variants')
    .select('id, sku, sizes, products_id');

  if (error) {
    console.error('Error fetching variants:', error.message);
    process.exit(1);
  }

  console.log(`Found ${variants.length} total variants. Processing UK size shifts (5->3 ... 11->9)...`);
  let updatedCount = 0;

  for (const v of variants) {
    const rawSizes = v.sizes || [];
    let hasChanges = false;

    const newSizes = rawSizes.map((item) => {
      let parsed = item;
      let wasString = false;
      if (typeof item === 'string') {
        try {
          parsed = JSON.parse(item);
          wasString = true;
        } catch {
          parsed = { size: item, unit: parseInt(item) >= 30 ? 'EU' : 'UK' };
        }
      }

      const oldSize = parsed.size;
      const unit = parsed.unit || (parseInt(oldSize) >= 30 ? 'EU' : 'UK');
      const newSize = convertSize(oldSize, unit);

      if (newSize !== oldSize) {
        hasChanges = true;
      }

      const updatedObj = { size: newSize, unit: unit };
      return wasString ? JSON.stringify(updatedObj) : updatedObj;
    });

    if (hasChanges) {
      // Sort sizes numerically for clean display
      newSizes.sort((a, b) => {
        const valA = typeof a === 'string' ? JSON.parse(a).size : a.size;
        const valB = typeof b === 'string' ? JSON.parse(b).size : b.size;
        return parseInt(valA) - parseInt(valB);
      });

      const { error: updateError } = await supabase
        .from('product_variants')
        .update({ sizes: newSizes })
        .eq('id', v.id);

      if (updateError) {
        console.error(`Failed to update variant ID ${v.id} (${v.sku}):`, updateError.message);
      } else {
        updatedCount++;
        const oldSummary = rawSizes.map(s => {
          try { const p = JSON.parse(s); return p.size; } catch { return s; }
        }).join(', ');
        const newSummary = newSizes.map(s => {
          try { const p = typeof s === 'string' ? JSON.parse(s) : s; return p.size; } catch { return s; }
        }).join(', ');

        console.log(`✓ Updated Variant ${v.id} (${v.sku}): [${oldSummary}] -> [${newSummary}]`);
      }
    }
  }

  console.log(`\n===========================================`);
  console.log(` Successfully updated ${updatedCount} variants in Supabase database!`);
  console.log(` All UK footwear sizes are now aligned to 3 - 9.`);
  console.log(`===========================================\n`);
}

updateSizesInDatabase();
