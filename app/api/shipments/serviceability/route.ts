import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { cookies } from 'next/headers'
import { shiprocketFetch } from '@/lib/shiprocket'
export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const pickupPostcode = searchParams.get('pickup_postcode')
    const deliveryPostcode = searchParams.get('delivery_postcode')
    const weight = searchParams.get('weight') || '0.5'
    const cod = searchParams.get('cod') || '0'
    const isReturn = searchParams.get('is_return') || '0'
    const declaredValue = searchParams.get('declared_value') || searchParams.get('order_value') || '100'
    const orderId = searchParams.get('order_id')

    if (!pickupPostcode || !deliveryPostcode) {
      return NextResponse.json(
        { error: 'pickup_postcode and delivery_postcode are required' },
        { status: 400 }
      )
    }

    let queryPath = `/courier/serviceability/?pickup_postcode=${encodeURIComponent(pickupPostcode)}&delivery_postcode=${encodeURIComponent(deliveryPostcode)}&weight=${encodeURIComponent(weight)}&cod=${encodeURIComponent(cod)}&is_return=${encodeURIComponent(isReturn)}&declared_value=${encodeURIComponent(declaredValue)}`

    if (orderId) {
      queryPath += `&order_id=${encodeURIComponent(orderId)}`
    }

    const serviceabilityRes = await shiprocketFetch(queryPath)

    const data = await serviceabilityRes.json().catch(() => ({}))

    if (!serviceabilityRes.ok || data.status === 400) {
      console.error(`[Serviceability] Shiprocket answered HTTP ${serviceabilityRes.status}`)
      return NextResponse.json(
        { error: data.message || data.data?.message || 'Failed to fetch serviceability from Shiprocket' },
        { status: serviceabilityRes.status === 401 ? 502 : serviceabilityRes.status || 400 }
      )
    }

    return NextResponse.json({ success: true, data })
  } catch (error: any) {
    console.error('[Serviceability] Shiprocket call failed:', error?.message || 'unknown error')
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    )
  }
}
