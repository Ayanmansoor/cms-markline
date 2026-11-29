"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Combobox } from "@/components/ui/combobox"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Users,
  UserCheck,
  Package,
  Link2,
  ShoppingBag,
  IndianRupee,
  Clock,
  CheckCircle2,
  Wallet,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react"
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts"
import { creatorService } from "@/services/creator.service"
import { formatINR } from "../components/creator-badges"

const PIE_COLORS = ["#f59e0b", "#f97316", "#3b82f6", "#10b981", "#ef4444", "#be123c"]

export function CreatorOverviewClient({ initialData }: { initialData?: any }) {
  const [range, setRange] = useState("30d")
  const [customFrom, setCustomFrom] = useState("")
  const [customTo, setCustomTo] = useState("")

  const { data, isLoading, isFetching, refetch, error } = useQuery({
    queryKey: ["creator-overview", range, customFrom, customTo],
    queryFn: () =>
      creatorService.getOverview({
        range,
        from: range === "custom" ? customFrom : undefined,
        to: range === "custom" ? customTo : undefined,
      }),
    initialData: range === "30d" ? initialData : undefined,
    enabled: range !== "custom" || Boolean(customFrom),
  })

  const summary = data?.summary || {}
  const charts = data?.charts || { timeSeries: [], topCreators: [], commissionDistribution: [] }

  const kpiCards = [
    { label: "Total Creators", value: summary.totalCreators ?? 0, icon: Users },
    { label: "Active Creators", value: summary.activeCreators ?? 0, icon: UserCheck },
    { label: "Assigned Products", value: summary.totalAssignedProducts ?? 0, icon: Package },
    { label: "Active Referral Links", value: summary.activeReferralLinks ?? 0, icon: Link2 },
    { label: "Attributed Orders", value: summary.totalAttributedOrders ?? 0, icon: ShoppingBag },
    {
      label: "Creator Net Revenue",
      value: formatINR(summary.netEligibleRevenue),
      sub: `Gross: ${formatINR(summary.grossOrderValue)}`,
      icon: IndianRupee,
    },
    { label: "Pending Commission", value: formatINR(summary.pendingCommission), icon: Clock },
    { label: "Approved Commission", value: formatINR(summary.approvedCommission), icon: CheckCircle2 },
    { label: "Paid Commission", value: formatINR(summary.paidCommission), icon: Wallet },
  ]

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-white flex flex-col h-screen overflow-hidden">
        <SiteHeader />
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 bg-background">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-4 border-b">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                Creator Management Overview
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Real-time creator attribution, eligible product revenue, and commission performance.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Combobox
                searchable={false}
                value={range}
                onValueChange={setRange}
                className="w-[150px] h-8"
                options={[
                  { value: "today", label: "Today" },
                  { value: "7d", label: "Last 7 days" },
                  { value: "30d", label: "Last 30 days" },
                  { value: "90d", label: "Last 90 days" },
                  { value: "custom", label: "Custom Range" },
                ]}
              />

              {range === "custom" && (
                <div className="flex items-center gap-1.5">
                  <Input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="h-8 text-xs w-[135px] bg-white"
                  />
                  <span className="text-xs text-muted-foreground">to</span>
                  <Input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="h-8 text-xs w-[135px] bg-white"
                  />
                </div>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                disabled={isFetching}
                className="h-8 text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
                Refresh
              </Button>

              <Link href="/creators">
                <Button size="sm" className="h-8 text-xs">
                  Directory <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Link>
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 font-medium">
              Failed to load creator overview: {(error as Error).message}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {kpiCards.map((card) => {
              const Icon = card.icon
              return (
                <Card key={card.label} className="border bg-white shadow-2xs">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {card.label}
                      </span>
                      <Icon className="w-4 h-4 text-muted-foreground" />
                    </div>
                    {isLoading ? (
                      <Skeleton className="h-7 w-24 mt-2" />
                    ) : (
                      <>
                        <div className="text-lg font-bold tracking-tight mt-1 text-foreground">
                          {card.value}
                        </div>
                        {card.sub && (
                          <p className="text-[11px] text-muted-foreground mt-0.5">{card.sub}</p>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="border bg-white shadow-2xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">
                  Creator-Generated Revenue Over Time
                </CardTitle>
                <CardDescription className="text-xs">
                  Excludes cancelled & refunded orders; compares Net Eligible vs Gross Order Value.
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {charts.timeSeries.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                    No revenue data in selected period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={charts.timeSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Area
                        type="monotone"
                        dataKey="grossRevenue"
                        name="Gross Order Value"
                        stroke="#94a3b8"
                        fill="#f1f5f9"
                      />
                      <Area
                        type="monotone"
                        dataKey="netRevenue"
                        name="Net Eligible Revenue"
                        stroke="#0f172a"
                        fill="#e2e8f0"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="border bg-white shadow-2xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">
                  Orders Attributed to Creators
                </CardTitle>
                <CardDescription className="text-xs">
                  Daily count of valid creator-attributed orders.
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {charts.timeSeries.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                    No attributed orders in selected period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.timeSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="orders" name="Attributed Orders" fill="#0f172a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="border bg-white shadow-2xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Top-Performing Creators</CardTitle>
                <CardDescription className="text-xs">
                  Ranked by net eligible product revenue generated.
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {charts.topCreators.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                    No creator performance data yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.topCreators} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="netRevenue" name="Net Revenue (₹)" fill="#18181b" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="border bg-white shadow-2xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Commission Distribution</CardTitle>
                <CardDescription className="text-xs">
                  Breakdown of commission amounts across statuses.
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {charts.commissionDistribution.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                    No commission records in selected period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts.commissionDistribution}
                        dataKey="amount"
                        nameKey="status"
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        label
                      >
                        {charts.commissionDistribution.map((_: any, idx: number) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}

