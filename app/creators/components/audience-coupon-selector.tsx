"use client"

import React, { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Ticket, X } from "lucide-react"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Combobox } from "@/components/ui/combobox"
import { creatorService } from "@/services/creator.service"
import {
  formatCouponDiscountLabel,
  getCouponLifecycleStatus,
} from "@/lib/creator/coupon"

interface AudienceCouponSelectorProps {
  value: string | null | undefined
  onChange: (couponId: string | null) => void
  initialCoupon?: any | null
  enabledByDefault?: boolean
}

function formatExpiry(expiresAt?: string | null) {
  if (!expiresAt) return "No expiry"
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(expiresAt))
  } catch {
    return "No expiry"
  }
}

export function CouponStatusBadge({ status }: { status?: string }) {
  const s = (status || "active").toLowerCase()
  const cls =
    s === "active"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : s === "upcoming"
      ? "bg-blue-50 text-blue-700 border-blue-200"
      : s === "inactive"
      ? "bg-slate-100 text-slate-600 border-slate-200"
      : "bg-red-50 text-red-700 border-red-200"

  return (
    <Badge variant="outline" className={`text-[10px] font-semibold capitalize ${cls}`}>
      {s}
    </Badge>
  )
}

export function AudienceCouponSelector({
  value,
  onChange,
  initialCoupon,
}: AudienceCouponSelectorProps) {
  const [enabled, setEnabled] = useState<boolean>(Boolean(value))

  useEffect(() => {
    setEnabled(Boolean(value))
  }, [value])

  const { data, isLoading } = useQuery({
    queryKey: ["creator-assignable-coupons", "CREATOR"],
    queryFn: () => creatorService.getAssignableCoupons({ coupon_type: "CREATOR" }),
    enabled,
  })

  const availableCoupons = data?.coupons || []

  const selectedCoupon =
    availableCoupons.find((c: any) => c.coupon_id === value) ||
    (initialCoupon && initialCoupon.coupon_id === value ? initialCoupon : null)

  const options = availableCoupons.map((c: any) => ({
    value: c.coupon_id,
    label: `${c.title || c.code} (${c.code})`,
    subLabel: `${c.discount_label || formatCouponDiscountLabel(c)} • Min ₹${Number(
      c.minimum_order_amount || 0
    )} • ${formatExpiry(c.expires_at)}`,
    keywords: `${c.title || ""} ${c.code || ""}`,
  }))

  // Keep already-assigned expired/inactive coupon visible as a labeled fallback option
  if (
    value &&
    initialCoupon &&
    initialCoupon.coupon_id === value &&
    !availableCoupons.some((c: any) => c.coupon_id === value)
  ) {
    const fallbackStatus = getCouponLifecycleStatus(initialCoupon)
    options.unshift({
      value: initialCoupon.coupon_id,
      label: `${initialCoupon.title || initialCoupon.code} (${initialCoupon.code})`,
      subLabel: `${formatCouponDiscountLabel(initialCoupon)} • Currently ${fallbackStatus}`,
      keywords: `${initialCoupon.title || ""} ${initialCoupon.code || ""}`,
    })
  }

  const selectedStatus = selectedCoupon
    ? selectedCoupon.status || getCouponLifecycleStatus(selectedCoupon)
    : null

  return (
    <div className="rounded-lg border border-slate-200 p-3 space-y-3 bg-slate-50/50">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Ticket className="w-3.5 h-3.5 text-slate-500" />
          <div>
            <Label className="text-xs font-semibold">Audience Discount</Label>
            <p className="text-[11px] text-muted-foreground">
              Assign an existing creator coupon to this referral link
            </p>
          </div>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={(checked) => {
            setEnabled(checked)
            if (!checked) {
              onChange(null)
            }
          }}
        />
      </div>

      {enabled && (
        <div className="space-y-2.5 pt-1">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Select Creator Coupon</Label>
            <Combobox
              value={value || ""}
              onValueChange={(next) => onChange(next || null)}
              disabled={isLoading}
              placeholder={isLoading ? "Loading creator coupons..." : "Select creator coupon..."}
              searchPlaceholder="Search by coupon title or code..."
              emptyText="No active creator coupons found."
              options={options}
            />
          </div>

          {selectedCoupon && (
            <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-bold text-slate-900">
                    {selectedCoupon.code}
                  </span>
                  {selectedStatus && <CouponStatusBadge status={selectedStatus} />}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    onChange(null)
                    setEnabled(false)
                  }}
                  className="h-6 px-2 text-[11px] text-slate-500 hover:text-red-600"
                >
                  <X className="w-3 h-3 mr-1" />
                  Remove
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-muted-foreground">Title: </span>
                  <span className="font-medium text-foreground">
                    {selectedCoupon.title || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Discount: </span>
                  <span className="font-semibold text-foreground">
                    {formatCouponDiscountLabel(selectedCoupon)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Min Order: </span>
                  <span className="font-medium text-foreground">
                    ₹{Number(selectedCoupon.minimum_order_amount || 0)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Max Discount: </span>
                  <span className="font-medium text-foreground">
                    {selectedCoupon.maximum_discount_amount
                      ? `₹${selectedCoupon.maximum_discount_amount}`
                      : "No cap"}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground">Expiry: </span>
                  <span className="font-medium text-foreground">
                    {formatExpiry(selectedCoupon.expires_at)}
                  </span>
                </div>
              </div>

              <p className="text-[10px] text-muted-foreground border-t border-slate-100 pt-1.5">
                Shared coupon limits (`usage_limit` and `per_user_limit`) apply globally across all
                creators using this coupon.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

