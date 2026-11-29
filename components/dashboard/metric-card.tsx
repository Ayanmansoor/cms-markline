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

export function MetricCard({ title, value, trend, trendType, subtitle, chart }: MetricCardProps) {
  const getTrendBadge = () => {
    if (trendType === "warning") {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded text-amber-700 bg-amber-50 border border-amber-200/50">
          <AlertTriangle className="size-3" />
          {trend}
        </span>
      )
    }
    if (trendType === "up") {
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded text-emerald-700 bg-emerald-50 border border-emerald-200/50">
          <ArrowUpRight className="size-3" />
          {trend}
        </span>
      )
    }
    if (trendType === "down") {
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded text-rose-700 bg-rose-50 border border-rose-200/50">
          <ArrowDownRight className="size-3" />
          {trend}
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded text-neutral-600 bg-neutral-100 border border-neutral-200/50">
        <CheckCircle2 className="size-3" />
        {trend}
      </span>
    )
  }

  return (
    <Card className="rounded-md border border-neutral-200/80 bg-white p-4 shadow-xs flex flex-col justify-between hover:border-neutral-300 transition-colors">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-medium text-neutral-500 tracking-tight">{title}</span>
        {getTrendBadge()}
      </div>

      <div className="flex flex-col">
        <div className="text-2xl font-bold tracking-tight text-neutral-900 leading-none">
          {value}
        </div>
        {subtitle && (
          <span className="text-[10px] font-medium text-neutral-400 mt-1 truncate">
            {subtitle}
          </span>
        )}
      </div>

      {chart && (
        <div className="w-full h-10 mt-3 pointer-events-none opacity-90">
          {chart}
        </div>
      )}
    </Card>
  )
}
