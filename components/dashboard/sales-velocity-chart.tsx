"use client"

import * as React from "react"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis, ResponsiveContainer } from "recharts"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { TrendingUp, AlertCircle } from "lucide-react"

export interface VelocityPoint {
  date: string
  revenue: number
  orders: number
}

interface SalesVelocityChartProps {
  data?: VelocityPoint[]
  isLoading?: boolean
}

const chartConfig = {
  revenue: {
    label: "Revenue (₹)",
    color: "#000000",
  },
  orders: {
    label: "Orders",
    color: "#10b981",
  },
} satisfies ChartConfig

export function SalesVelocityChart({ data = [], isLoading = false }: SalesVelocityChartProps) {
  const [metric, setMetric] = React.useState<"revenue" | "orders">("revenue")

  const totalPeriodRevenue = data.reduce((sum, item) => sum + (item.revenue || 0), 0)
  const totalPeriodOrders = data.reduce((sum, item) => sum + (item.orders || 0), 0)

  return (
    <Card className="rounded-md border border-neutral-200/80 bg-white shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-neutral-100">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="size-4 text-neutral-500" />
            <CardTitle className="text-xs font-semibold text-neutral-900">
              Sales & Order Velocity
            </CardTitle>
            <span className="text-[10px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded font-mono font-semibold">
              Live API
            </span>
          </div>
          <CardDescription className="text-[11px] text-neutral-400 mt-0.5">
            {isLoading
              ? "Fetching live transactions from database..."
              : `Total ₹${totalPeriodRevenue.toLocaleString("en-IN")} revenue • ${totalPeriodOrders} orders recorded`}
          </CardDescription>
        </div>
        <CardAction>
          <div className="inline-flex items-center gap-1 bg-neutral-100/80 p-0.5 rounded-md">
            <button
              onClick={() => setMetric("revenue")}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-all cursor-pointer ${
                metric === "revenue"
                  ? "bg-black text-white shadow-xs font-semibold"
                  : "text-neutral-500 hover:text-black"
              }`}
            >
              Revenue (₹)
            </button>
            <button
              onClick={() => setMetric("orders")}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-all cursor-pointer ${
                metric === "orders"
                  ? "bg-black text-white shadow-xs font-semibold"
                  : "text-neutral-500 hover:text-black"
              }`}
            >
              Orders ({totalPeriodOrders})
            </button>
          </div>
        </CardAction>
      </CardHeader>

      <CardContent className="pt-4 px-4 pb-3">
        {isLoading ? (
          <div className="h-[220px] w-full flex items-center justify-center bg-neutral-50/50 rounded-md">
            <div className="flex flex-col items-center gap-2">
              <div className="size-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
              <span className="text-xs text-neutral-400 font-medium">Loading velocity curve...</span>
            </div>
          </div>
        ) : data.length === 0 ? (
          <div className="h-[220px] w-full flex items-center justify-center bg-neutral-50/30 rounded-md border border-dashed border-neutral-200">
            <div className="flex flex-col items-center gap-1.5 text-center p-4">
              <AlertCircle className="size-5 text-neutral-400" />
              <p className="text-xs font-semibold text-neutral-700">No Orders in Selected Period</p>
              <p className="text-[11px] text-neutral-400 max-w-xs">
                Zero transactions occurred during this analytical window in Supabase.
              </p>
            </div>
          </div>
        ) : (
          <ChartContainer config={chartConfig} className="aspect-auto h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="velocityGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor={metric === "revenue" ? "#000000" : "#10b981"}
                      stopOpacity={0.18}
                    />
                    <stop
                      offset="95%"
                      stopColor={metric === "revenue" ? "#000000" : "#10b981"}
                      stopOpacity={0.0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  tick={{ fontSize: 10, fill: "#94a3b8" }}
                  tickFormatter={(value) => {
                    if (!value) return ""
                    const d = new Date(value)
                    return `${d.getDate()} ${d.toLocaleString("default", { month: "short" })}`
                  }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  tick={{ fontSize: 10, fill: "#94a3b8" }}
                  tickFormatter={(value) =>
                    metric === "revenue"
                      ? value >= 1000
                        ? `₹${(value / 1000).toFixed(0)}k`
                        : `₹${value}`
                      : value
                  }
                />
                <ChartTooltip
                  cursor={{ stroke: "#cbd5e1", strokeWidth: 1 }}
                  content={
                    <ChartTooltipContent
                      labelFormatter={(value) =>
                        new Date(value).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })
                      }
                      indicator="dot"
                    />
                  }
                />
                <Area
                  type="monotone"
                  dataKey={metric}
                  stroke={metric === "revenue" ? "#000000" : "#10b981"}
                  strokeWidth={2}
                  fill="url(#velocityGrad)"
                  isAnimationActive={true}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
