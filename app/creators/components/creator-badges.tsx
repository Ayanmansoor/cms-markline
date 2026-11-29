import React from "react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export function formatINR(amount: number | string | null | undefined): string {
  const num = Number(amount || 0)
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(num)
}

const CREATOR_STATUS_STYLES: Record<string, { badge: string; dot: string }> = {
  approved: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    dot: "bg-emerald-500",
  },
  pending: {
    badge: "bg-amber-50 text-amber-700 border-amber-200/80",
    dot: "bg-amber-500",
  },
  suspended: {
    badge: "bg-orange-50 text-orange-700 border-orange-200/80",
    dot: "bg-orange-500",
  },
  rejected: {
    badge: "bg-red-50 text-red-700 border-red-200/80",
    dot: "bg-red-500",
  },
}

export function CreatorStatusBadge({ status }: { status?: string }) {
  const key = (status || "pending").toLowerCase()
  const style = CREATOR_STATUS_STYLES[key] || CREATOR_STATUS_STYLES.pending
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[11px] font-semibold rounded-md px-2 py-0.5 capitalize gap-1.5",
        style.badge
      )}
    >
      <span className={cn("w-1.5 h-1.5 rounded-full", style.dot)} />
      {key}
    </Badge>
  )
}

const ASSIGNMENT_STYLES: Record<string, string> = {
  assigned: "bg-slate-100 text-slate-700 border-slate-200",
  sent: "bg-blue-50 text-blue-700 border-blue-200",
  received: "bg-emerald-50 text-emerald-700 border-emerald-200",
  cancelled: "bg-red-50 text-red-700 border-red-200",
}

export function AssignmentStatusBadge({ status }: { status?: string }) {
  const key = (status || "assigned").toLowerCase()
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[11px] font-semibold rounded-md px-2 py-0.5 capitalize",
        ASSIGNMENT_STYLES[key] || ASSIGNMENT_STYLES.assigned
      )}
    >
      {key}
    </Badge>
  )
}

const COMMISSION_STYLES: Record<string, string> = {
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  on_hold: "bg-orange-50 text-orange-700 border-orange-200",
  approved: "bg-blue-50 text-blue-700 border-blue-200",
  paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
  reversed: "bg-rose-50 text-rose-700 border-rose-200",
}

export function CommissionStatusBadge({ status }: { status?: string }) {
  const key = (status || "pending").toLowerCase()
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[11px] font-semibold rounded-md px-2 py-0.5 capitalize",
        COMMISSION_STYLES[key] || COMMISSION_STYLES.pending
      )}
    >
      {key.replace("_", " ")}
    </Badge>
  )
}

