// Order rules with no server-only imports, so client components can use them too.

/** Order fulfillment statuses in the order an order moves through them. */
export const FULFILLMENT_FLOW = [
  'Pending',
  'Confirmed',
  'Packed',
  'Ready To Ship',
  'Shipped',
  'Delivered',
  'Completed',
] as const

/** Statuses an admin may set by hand on the order. Shipped/Delivered come from the shipment. */
export const ADMIN_SETTABLE_FULFILLMENT = ['Confirmed', 'Packed', 'Ready To Ship'] as const

export function fulfillmentRank(status: string | null | undefined): number {
  return FULFILLMENT_FLOW.indexOf((status || 'Pending') as (typeof FULFILLMENT_FLOW)[number])
}

/** Cash on delivery order, judged like the storefront and lib/email-notifications.ts do. */
export function isCodOrder(order: { order_mode?: string | null; payment_method?: string | null }): boolean {
  const mode = String(order.order_mode || '').toUpperCase()
  if (mode) return mode === 'CASH'
  const method = String(order.payment_method || '').toLowerCase()
  return method === 'cod' || method === 'cash'
}

/** True for a Cancelled status in any letter case. The database only holds 'Cancelled'; this is a safety net. */
export function isCancelledStatus(value: string | null | undefined): boolean {
  return String(value ?? '').trim().toLowerCase() === 'cancelled'
}

/** Every value of the shipment_status enum in the database. */
export const SHIPMENT_STATUSES = [
  'Pending', 'Ready To Ship', 'AWB Generated', 'Pickup Scheduled', 'Picked Up', 'In Transit',
  'Reached Destination Hub', 'Out For Delivery', 'Delivered', 'Returned To Warehouse',
  'Cancelled', 'RTO', 'Lost', 'Damaged',
] as const

/** Every value of the shipment_type enum in the database. */
export const SHIPMENT_TYPES = ['Forward', 'Reverse', 'Replacement'] as const

export function isShipmentStatus(value: unknown): boolean {
  return typeof value === 'string' && (SHIPMENT_STATUSES as readonly string[]).includes(value)
}

export function isShipmentType(value: unknown): boolean {
  return typeof value === 'string' && (SHIPMENT_TYPES as readonly string[]).includes(value)
}

/** The normal path of a forward shipment, first step to last. */
export const FORWARD_SHIPMENT_CHAIN = [
  'Pending', 'Ready To Ship', 'AWB Generated', 'Pickup Scheduled', 'Picked Up', 'In Transit',
  'Reached Destination Hub', 'Out For Delivery', 'Delivered',
] as const

/** Problem or return states. A shipment can only get here after the courier has picked it up. */
export const SHIPMENT_EXCEPTION_STATUSES = ['Returned To Warehouse', 'RTO', 'Lost', 'Damaged'] as const

export function forwardShipmentRank(status: string | null | undefined): number {
  return FORWARD_SHIPMENT_CHAIN.indexOf((status || 'Pending') as (typeof FORWARD_SHIPMENT_CHAIN)[number])
}

function isExceptionStatus(status: string | null | undefined): boolean {
  return (SHIPMENT_EXCEPTION_STATUSES as readonly string[]).includes(status || '')
}

/**
 * Can an admin move a FORWARD shipment from one status to another by hand?
 * - Staying on the same status is always fine.
 * - Delivered and Cancelled are final.
 * - Cancelled cannot be set by hand (use Cancel order).
 * - No move back to an earlier step of the chain.
 * - RTO, Lost, Damaged and Returned To Warehouse only from Picked Up or later
 *   (or from another one of those problem states).
 */
export function checkForwardStatusChange(
  from: string | null | undefined,
  to: string
): { ok: true } | { ok: false; reason: string } {
  const current = from || 'Pending'
  if (to === current) return { ok: true }
  if (current === 'Delivered' || current === 'Cancelled') {
    return { ok: false, reason: `A ${current} shipment cannot be changed to another status.` }
  }
  if (to === 'Cancelled') {
    return { ok: false, reason: 'Use Cancel order on the order page' }
  }
  if (isExceptionStatus(to)) {
    if (isExceptionStatus(current) || forwardShipmentRank(current) >= forwardShipmentRank('Picked Up')) return { ok: true }
    return { ok: false, reason: `"${to}" is only possible after the shipment is Picked Up.` }
  }
  const toRank = forwardShipmentRank(to)
  if (toRank === -1) return { ok: false, reason: `Unknown shipment status "${to}".` }
  if (isExceptionStatus(current)) {
    return { ok: false, reason: `A shipment that is ${current} cannot go back to "${to}".` }
  }
  if (toRank < forwardShipmentRank(current)) {
    return { ok: false, reason: `A shipment cannot go back from "${current}" to the earlier step "${to}".` }
  }
  return { ok: true }
}

/** Every value of the pickup_status enum in the database. */
export const PICKUP_STATUSES = [
  'Pending', 'Scheduled', 'Pickup Requested', 'Picked Up', 'In Transit',
  'Delivered to Warehouse', 'Cancelled', 'Failed',
] as const

export function isPickupStatus(value: unknown): boolean {
  return typeof value === 'string' && (PICKUP_STATUSES as readonly string[]).includes(value)
}

/** The normal path of a REVERSE (return) shipment, first step to last. pickup_status is its progress field. */
export const REVERSE_PICKUP_CHAIN = [
  'Pending', 'Scheduled', 'Pickup Requested', 'Picked Up', 'In Transit', 'Delivered to Warehouse',
] as const

/** Return pickup states where the parcel is already with the courier or at the warehouse. */
export const REVERSE_HANDED_OVER_PICKUP_STATUSES = ['Picked Up', 'In Transit', 'Delivered to Warehouse'] as const

export function reversePickupRank(status: string | null | undefined): number {
  return REVERSE_PICKUP_CHAIN.indexOf((status || 'Pending') as (typeof REVERSE_PICKUP_CHAIN)[number])
}

/**
 * The shipment_status a REVERSE shipment gets when its pickup_status changes.
 * null means "leave shipment_status as it is" (Failed, or an unknown value).
 */
export function reverseShipmentStatusFor(pickupStatus: string | null | undefined): string | null {
  switch (pickupStatus || 'Pending') {
    case 'Pending': return 'Pending'
    case 'Scheduled': return 'Pickup Scheduled'
    case 'Pickup Requested': return 'Pickup Scheduled'
    case 'Picked Up': return 'Picked Up'
    case 'In Transit': return 'In Transit'
    case 'Delivered to Warehouse': return 'Returned To Warehouse'
    case 'Cancelled': return 'Cancelled'
    default: return null
  }
}

/**
 * Can an admin move a REVERSE shipment's pickup_status from one value to another by hand?
 * - Staying on the same value is always fine.
 * - Delivered to Warehouse and Cancelled are final.
 * - Cancelled cannot be set by hand (use "Cancel return pickup", which also cancels at Shiprocket).
 * - Failed only from Scheduled or Pickup Requested.
 * - From Failed only Scheduled again (a new attempt).
 * - No move back to an earlier step of the chain.
 */
export function checkReversePickupChange(
  from: string | null | undefined,
  to: string
): { ok: true } | { ok: false; reason: string } {
  const current = from || 'Pending'
  if (!isPickupStatus(to)) return { ok: false, reason: `Unknown pickup status "${to}".` }
  if (to === current) return { ok: true }
  if (current === 'Delivered to Warehouse' || current === 'Cancelled') {
    return { ok: false, reason: `A return that is ${current} cannot be changed to another pickup status.` }
  }
  if (to === 'Cancelled') {
    return { ok: false, reason: 'Use "Cancel return pickup" to cancel a return' }
  }
  if (to === 'Failed') {
    if (current === 'Scheduled' || current === 'Pickup Requested') return { ok: true }
    return { ok: false, reason: '"Failed" is only possible when the pickup is Scheduled or Pickup Requested.' }
  }
  if (current === 'Failed') {
    if (to === 'Scheduled') return { ok: true }
    return { ok: false, reason: `After a failed pickup, only "Scheduled" (a new attempt) or "Cancel return pickup" is possible.` }
  }
  const fromRank = reversePickupRank(current)
  if (fromRank === -1) return { ok: false, reason: `Unknown current pickup status "${current}".` }
  if (reversePickupRank(to) < fromRank) {
    return { ok: false, reason: `A return cannot go back from "${current}" to the earlier step "${to}".` }
  }
  return { ok: true }
}

/** Can a REVERSE shipment still be cancelled with "Cancel return pickup"? */
export function canCancelReturnPickup(pickupStatus: string | null | undefined, shipmentStatus?: string | null): boolean {
  const current = pickupStatus || 'Pending'
  if (isCancelledStatus(shipmentStatus)) return false
  if (current === 'Cancelled') return false
  return !(REVERSE_HANDED_OVER_PICKUP_STATUSES as readonly string[]).includes(current)
}

/**
 * The status to show for a shipment in the CMS. A REVERSE shipment shows the shipment status that
 * belongs to its pickup_status (so older rows that were never kept in step also show the truth);
 * every other type shows shipment_status.
 */
export function displayShipmentStatus(s: {
  shipment_type?: string | null
  shipment_status?: string | null
  pickup_status?: string | null
}): string {
  if (s.shipment_type === 'Reverse') {
    return reverseShipmentStatusFor(s.pickup_status) || s.shipment_status || 'Pending'
  }
  return s.shipment_status || 'Pending'
}

// ---- Returns (whole-order return pickups). Defaults until the owner confirms the policy. ----

/** Days after the forward shipment's delivered_at in which a return can be created (website policy: 48 hours). */
export const RETURN_WINDOW_DAYS = 2

/** Order fulfillment statuses that allow a return. */
export const RETURNABLE_FULFILLMENT_STATUSES = ['Delivered', 'Completed'] as const

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * A return that still counts for the "one return per order" rule: a REVERSE shipment that is not
 * cancelled. A Failed pickup still counts (it can be scheduled again or cancelled).
 */
export function isActiveReturn(s: {
  shipment_type?: string | null
  pickup_status?: string | null
  shipment_status?: string | null
}): boolean {
  if (s.shipment_type !== 'Reverse') return false
  return !isCancelledStatus(s.pickup_status) && !isCancelledStatus(s.shipment_status)
}

type ShipmentForReturn = {
  id?: number | string | null
  shipment_type?: string | null
  shipment_status?: string | null
  pickup_status?: string | null
  delivered_at?: string | null
  created_at?: string | null
}

/** The newest Delivered FORWARD shipment of an order (by delivered_at, then created_at), or null. */
export function latestDeliveredForward<T extends ShipmentForReturn>(shipments: T[]): T | null {
  const delivered = shipments.filter(s => s.shipment_type === 'Forward' && s.shipment_status === 'Delivered')
  delivered.sort((a, b) =>
    String(b.delivered_at || '').localeCompare(String(a.delivered_at || '')) ||
    String(b.created_at || '').localeCompare(String(a.created_at || ''))
  )
  return delivered[0] || null
}

export type ReturnEligibility =
  | { ok: true; deadline: string; hoursLeft: number; daysLeft: number }
  | { ok: false; code: 'ORDER' | 'SHIPMENT' | 'NO_DATE' | 'WINDOW' | 'ACTIVE_RETURN'; reason: string }

/**
 * Can a return be created for this order now?
 * - order fulfillment_status is Delivered or Completed (Cancelled never)
 * - forwardShipment is a Forward shipment that is Delivered and has a delivered_at date
 * - now is at most RETURN_WINDOW_DAYS after delivered_at (the last moment is still allowed)
 * - no active return yet (see isActiveReturn)
 * Payment status does not matter: COD and online orders can both be returned.
 */
export function returnEligibility(
  order: { fulfillment_status?: string | null } | null | undefined,
  forwardShipment: ShipmentForReturn | null | undefined,
  reverseShipments: ShipmentForReturn[],
  now: number | Date = Date.now()
): ReturnEligibility {
  if (!order) return { ok: false, code: 'ORDER', reason: 'Order not found.' }
  const status = order.fulfillment_status || 'Pending'
  if (isCancelledStatus(status)) {
    return { ok: false, code: 'ORDER', reason: 'This order is cancelled. A return cannot be created.' }
  }
  if (!(RETURNABLE_FULFILLMENT_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, code: 'ORDER', reason: `This order is "${status}", not Delivered. A return is only possible after the order is delivered.` }
  }
  if (!forwardShipment || forwardShipment.shipment_type !== 'Forward') {
    return { ok: false, code: 'SHIPMENT', reason: 'This order has no delivered forward shipment, so a return cannot be created.' }
  }
  if (forwardShipment.shipment_status !== 'Delivered') {
    return { ok: false, code: 'SHIPMENT', reason: `The forward shipment #SHP-${forwardShipment.id} is "${forwardShipment.shipment_status || 'Pending'}", not Delivered. A return is only possible after delivery.` }
  }
  const deliveredMs = forwardShipment.delivered_at ? new Date(forwardShipment.delivered_at).getTime() : NaN
  if (!Number.isFinite(deliveredMs)) {
    return { ok: false, code: 'NO_DATE', reason: `The forward shipment #SHP-${forwardShipment.id} has no delivery date, so the ${RETURN_WINDOW_DAYS}-day return window cannot be checked.` }
  }
  const nowMs = now instanceof Date ? now.getTime() : now
  const deadlineMs = deliveredMs + RETURN_WINDOW_DAYS * DAY_MS
  if (nowMs > deadlineMs) {
    return { ok: false, code: 'WINDOW', reason: `The return window (${RETURN_WINDOW_DAYS} days after delivery) ended on ${new Date(deadlineMs).toISOString().slice(0, 16).replace('T', ' ')} UTC.` }
  }
  const active = reverseShipments.find(isActiveReturn)
  if (active) {
    return { ok: false, code: 'ACTIVE_RETURN', reason: `This order already has an active return (#SHP-${active.id}). Cancel it first if a new one is needed.` }
  }
  const msLeft = deadlineMs - nowMs
  return {
    ok: true,
    deadline: new Date(deadlineMs).toISOString(),
    hoursLeft: Math.floor(msLeft / (60 * 60 * 1000)),
    daysLeft: Math.round((msLeft / DAY_MS) * 10) / 10,
  }
}

/** Readable names for the pickup_status values of a return. */
export const RETURN_PICKUP_LABELS: Record<(typeof PICKUP_STATUSES)[number], string> = {
  'Pending': 'Pending',
  'Scheduled': 'Pickup Scheduled',
  'Pickup Requested': 'Pickup Requested',
  'Picked Up': 'Picked Up',
  'In Transit': 'In Transit',
  'Delivered to Warehouse': 'Returned to Warehouse',
  'Cancelled': 'Cancelled',
  'Failed': 'Pickup Failed',
}
