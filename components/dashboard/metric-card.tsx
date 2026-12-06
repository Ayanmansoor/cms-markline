import React from "react"
import { Card } from "@/components/ui/card"
import { ArrowUpRight, ArrowDownRight, AlertTriangle, CheckCircle2 } from "lucide-react"

export interface MetricCardProps {
  title: string
  value: string | number
  trend: string
  trendType: "up" | "down" | "warning" | "neutral"
  subtitle?: string
  chart?: React.ReactNode
}

export function MetricCard({ title, value, trend, trendType, subtitle }: MetricCardProps) {
  const getTrendBadge = () => {
    if (trendType === "warning") {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md text-amber-700 bg-amber-50 border border-amber-200/80 tabular-nums">
          <AlertTriangle className="size-3" strokeWidth={1.5} />
          {trend}
        </span>
      )
    }
    if (trendType === "up") {
      return (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium px-2 py-0.5 rounded-md text-emerald-700 bg-emerald-50 border border-emerald-200/80 tabular-nums">
          <ArrowUpRight className="size-3" strokeWidth={1.5} />
          {trend}
        </span>
      )
    }
    if (trendType === "down") {
      return (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium px-2 py-0.5 rounded-md text-rose-700 bg-rose-50 border border-rose-200/80 tabular-nums">
          <ArrowDownRight className="size-3" strokeWidth={1.5} />
          {trend}
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-medium px-2 py-0.5 rounded-md text-neutral-600 bg-neutral-100 border border-neutral-200 tabular-nums">
        <CheckCircle2 className="size-3" strokeWidth={1.5} />
        {trend}
      </span>
    )
  }

  return (
    <Card className="rounded-xl border border-neutral-200 bg-white p-5 shadow-none flex flex-col justify-between gap-3 hover:border-neutral-300 transition-colors">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-neutral-500">{title}</span>
        {getTrendBadge()}
      </div>

      <div className="flex flex-col gap-1">
        <div className="text-2xl font-semibold tracking-tight text-neutral-900 leading-none tabular-nums">
          {value}
        </div>
        {subtitle && (
          <span className="text-xs font-normal text-neutral-500 truncate">
            {subtitle}
          </span>
        )}
      </div>
    </Card>
  )
}
