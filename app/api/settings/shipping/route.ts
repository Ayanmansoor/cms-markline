import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'

async function getSupabaseClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (serviceRoleKey) {
    return createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )
  }
  return await createServerClient()
}

const ALLOWED_SHIPPING_MODES = ['FIXED', 'DISTANCE'] as const

// GET all configuration rows
export async function GET() {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const supabase = await getSupabaseClient()
    const { data: settings, error } = await supabase
      .from('configuration')
      .select('*')
      .order('id', { ascending: true })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, settings: settings || [] })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}

// POST create new configuration row
export async function POST(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const supabase = await getSupabaseClient()
    const body = await request.json()

    const {
      shipping_enabled = true,
      free_delivery_enabled = true,
      free_delivery_min_amount = 600.00,
      shipping_charge = 79.00,
      shipping_charge_mode = 'FIXED',
      tax_enabled = true,
      tax_rate = 5.00,
      prices_include_tax = true,
    } = body

    const minAmount = Number(free_delivery_min_amount)
    const charge = Number(shipping_charge)
    const normalizedMode = String(shipping_charge_mode || 'FIXED').toUpperCase()
    const parsedTaxRate = Number(tax_rate)

    if (isNaN(minAmount) || minAmount < 0) {
      return NextResponse.json({ error: 'Invalid free delivery minimum amount' }, { status: 400 })
    }
    if (isNaN(charge) || charge < 0) {
      return NextResponse.json({ error: 'Invalid shipping charge' }, { status: 400 })
    }
    if (!ALLOWED_SHIPPING_MODES.includes(normalizedMode as any)) {
      return NextResponse.json({ error: 'Invalid shipping charge mode' }, { status: 400 })
    }
    if (isNaN(parsedTaxRate) || parsedTaxRate < 0 || parsedTaxRate > 100) {
      return NextResponse.json({ error: 'Tax rate must be between 0 and 100' }, { status: 400 })
    }

    const { data, error } = await supabase
      .from('configuration')
      .insert({
        shipping_enabled: Boolean(shipping_enabled),
        free_delivery_enabled: Boolean(free_delivery_enabled),
        free_delivery_min_amount: minAmount,
        shipping_charge: charge,
        shipping_charge_mode: normalizedMode,
        tax_enabled: Boolean(tax_enabled),
        tax_rate: parsedTaxRate,
        prices_include_tax: Boolean(prices_include_tax),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, setting: data })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
