import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'
import { normalizeWarehousePhone, warehouseProblems } from '@/lib/warehouseValidation'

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

export async function GET() {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const supabase = await getSupabaseClient()
    const { data: warehouses, error } = await supabase
      .from('warehouses')
      .select('*')
      .order('id', { ascending: true })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, warehouses: warehouses || [] })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const supabase = await getSupabaseClient()
    const body = await request.json()

    const {
      name,
      contactPerson,
      phone,
      email,
      addressLine1,
      addressLine2,
      landmark,
      city,
      state,
      country,
      pincode,
      latitude,
      longitude,
      gstNumber,
      isDefault,
      isActive
    } = body

    const problems = warehouseProblems({ name, contactPerson, phone, email, addressLine1, city, state, pincode })
    if (problems.length > 0) {
      return NextResponse.json({ error: problems[0].message, field: problems[0].field }, { status: 400 })
    }
    if (typeof country !== 'string' || !country.trim()) {
      return NextResponse.json({ error: 'Country is required' }, { status: 400 })
    }

    // If setting as default, unset other defaults
    if (isDefault) {
      await supabase
        .from('warehouses')
        .update({ is_default: false })
        .eq('is_default', true)
    }

    const { data, error } = await supabase
      .from('warehouses')
      .insert({
        name: String(name).trim(),
        contact_person: String(contactPerson).trim(),
        phone: normalizeWarehousePhone(phone),
        email: String(email).trim(),
        address_line_1: String(addressLine1).trim(),
        address_line_2: addressLine2?.trim() || null,
        landmark: landmark?.trim() || null,
        city: String(city).trim(),
        state: String(state).trim(),
        country: country.trim(),
        pincode: String(pincode).trim(),
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
        gst_number: gstNumber?.trim() || null,
        is_default: isDefault === true,
        is_active: isActive !== false
      })
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, warehouse: data })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
