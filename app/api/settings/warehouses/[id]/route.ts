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

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    const supabase = await getSupabaseClient()
    const body = await request.json()

    // Only the fields that are sent are checked, so switching default / active still works.
    const problems = warehouseProblems({
      name: body.name,
      contactPerson: body.contactPerson,
      phone: body.phone,
      email: body.email,
      addressLine1: body.addressLine1,
      city: body.city,
      state: body.state,
      pincode: body.pincode
    }, { partial: true })
    if (problems.length > 0) {
      return NextResponse.json({ error: problems[0].message, field: problems[0].field }, { status: 400 })
    }

    const updatePayload: any = {}
    if (body.name !== undefined) updatePayload.name = String(body.name).trim()
    if (body.contactPerson !== undefined) updatePayload.contact_person = String(body.contactPerson).trim()
    if (body.phone !== undefined) updatePayload.phone = normalizeWarehousePhone(body.phone)
    if (body.email !== undefined) updatePayload.email = String(body.email).trim()
    if (body.addressLine1 !== undefined) updatePayload.address_line_1 = String(body.addressLine1).trim()
    if (body.addressLine2 !== undefined) updatePayload.address_line_2 = body.addressLine2?.trim() || null
    if (body.landmark !== undefined) updatePayload.landmark = body.landmark?.trim() || null
    if (body.city !== undefined) updatePayload.city = String(body.city).trim()
    if (body.state !== undefined) updatePayload.state = String(body.state).trim()
    if (body.country !== undefined) updatePayload.country = body.country?.trim() || null
    if (body.pincode !== undefined) updatePayload.pincode = String(body.pincode).trim()
    if (body.latitude !== undefined) updatePayload.latitude = body.latitude ? Number(body.latitude) : null
    if (body.longitude !== undefined) updatePayload.longitude = body.longitude ? Number(body.longitude) : null
    if (body.gstNumber !== undefined) updatePayload.gst_number = body.gstNumber?.trim() || null
    if (body.isDefault !== undefined) updatePayload.is_default = body.isDefault === true
    if (body.isActive !== undefined) updatePayload.is_active = body.isActive === true

    // If setting as default, unset other defaults
    if (body.isDefault === true) {
      await supabase
        .from('warehouses')
        .update({ is_default: false })
        .eq('is_default', true)
        .neq('id', id)
    }

    updatePayload.updated_at = new Date().toISOString()

    const { data, error } = await supabase
      .from('warehouses')
      .update(updatePayload)
      .eq('id', id)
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

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    const supabase = await getSupabaseClient()

    const { error } = await supabase
      .from('warehouses')
      .delete()
      .eq('id', id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
