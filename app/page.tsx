"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { MetricCard } from "@/components/dashboard/metric-card"
import { MetricSparkline } from "@/components/dashboard/metric-sparkline"
import { RecentOrdersTable } from "@/components/dashboard/recent-orders-table"
import { TopSellingProducts } from "@/components/dashboard/top-selling-products"
import { SalesVelocityChart } from "@/components/dashboard/sales-velocity-chart"
import {
  Download,
  Plus,
  Sparkles,
  PackageCheck,
  AlertTriangle,
  ArrowRight,
  Boxes,
} from "lucide-react"

// Real fulfillment progress calculation based on actual Supabase order lifecycle
function calculateRealProgress(fulfillmentStatus?: string, paymentStatus?: string): number {
  const f = (fulfillmentStatus || "").toUpperCase()
  const p = (paymentStatus || "").toUpperCase()
  if (f === "DELIVERED" || f === "COMPLETED") return 100
  if (f === "SHIPPED" || f === "IN_TRANSIT") return 75
  if (f === "READY_TO_SHIP" || f === "READY TO SHIP" || f === "PACKED") return 50
  if (f === "CONFIRMED" || f === "PROCESSING") return 35
  if (p === "PAID") return 20
  if (f === "CANCELLED" || f === "FAILED") return 0
  return 10 // Pending
}

export default function DashboardPage() {
  const router = useRouter()
  const [timeRange, setTimeRange] = useState<string>("1M")
  const [activeTab, setActiveTab] = useState<string>("overview")

  // 1. Fetch Real Performance Metrics, Stock Health & Velocity Curve from Supabase
  const { data: analyticsData, isLoading: isAnalyticsLoading } = useQuery({
    queryKey: ["analytics-overview", timeRange],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/overview?range=${timeRange}`)
      if (!res.ok) throw new Error("Failed to fetch analytics")
      return res.json()
    },
    staleTime: 1000 * 60 * 5,
  })

  // 2. Fetch Real Recent Orders from Supabase
  const { data: ordersData } = useQuery({
    queryKey: ["dashboard-recent-orders"],
    queryFn: async () => {
      const res = await fetch("/api/orders?page=1&limit=8")
      if (!res.ok) throw new Error("Failed to fetch recent orders")
      return res.json()
    },
  })

  // 3. Fetch Real Top Selling Products from Supabase product & order_items
  const { data: topProductsData } = useQuery({
    queryKey: ["dashboard-top-selling-products"],
    queryFn: async () => {
      const res = await fetch("/api/analytics/top-products")
      if (!res.ok) throw new Error("Failed to fetch top selling products")
      return res.json()
    },
  })

  const metrics = analyticsData?.metrics || {
    totalRevenue: { value: "₹0.00", trend: "0.0%", trendType: "up", sparkline: [] },
    activeOrders: { value: "0", trend: "0.0%", trendType: "up", sparkline: [] },
    stockHealth: {
      value: "0",
      trend: "0 Low",
      trendType: "up",
      sparkline: [],
      totalSKUs: 0,
      inventoryValue: "₹0",
      lowStockCount: 0,
    },
    conversionRate: { value: "0.00%", trend: "0.0%", trendType: "up", sparkline: [] },
    avgOrderValue: { value: "₹0.00", trend: "0.0%", trendType: "up", sparkline: [] },
  }

  // Real orders mapped directly from Supabase /api/orders
  const rawOrders = ordersData?.orders || []
  const formattedOrders = rawOrders.map((o: any) => {
    return {
      id: o.order_number || `ORD-${o.id.toString().slice(0, 6)}`,
      rawId: o.id,
      name: o.customer_name || "Storefront Guest",
      productName: o.product_name || o.productName || "Markline Product",
      amount: `₹${Number(o.grand_total || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      status: o.fulfillment_status || o.payment_status || "Pending",
      initials: o.customer_initials || "PR",
      avatarBg: o.avatar_bg || "bg-neutral-100",
      avatarText: o.avatar_text || "text-neutral-700",
      imgUrl: o.image_url || null,
      progressPct: calculateRealProgress(o.fulfillment_status, o.payment_status),
    }
  })

  // Real products mapped directly from Supabase /api/analytics/top-products
  const formattedProducts = topProductsData?.products || []

  // Real velocity curve series from Supabase /api/analytics/overview
  const realVelocityChart = analyticsData?.velocityChart || []

  const timeRanges = [
    { label: "1 Month", value: "1M" },
    { label: "3 Months", value: "3M" },
    { label: "6 Months", value: "6M" },
    { label: "1 Year", value: "1Y" },
  ] as const

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "pipeline", label: "Order Pipeline" },
    { id: "velocity", label: "Sales Velocity" },
  ]

  const stockInfo = metrics.stockHealth || {
    value: "0",
    trend: "Healthy",
    trendType: "up",
    sparkline: [],
    totalSKUs: 0,
    inventoryValue: "₹0",
    lowStockCount: 0,
  }

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-neutral-50/40">
        <SiteHeader />

        <main className="flex flex-1 flex-col p-6 gap-6 max-w-7xl">
          {/* Header with Title & Action Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-md bg-black text-white shadow-xs">
                <Sparkles className="size-4" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-neutral-900 leading-tight">
                  Dashboard Overview
                </h1>
                <p className="text-xs text-neutral-500">
                  Live real-time performance, inventory stock, and pipeline from Supabase.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs text-neutral-700 border-neutral-200 bg-white hover:bg-neutral-50 rounded-md shadow-xs h-8"
              >
                <Download className="size-3.5" />
                <span>Export CSV</span>
              </Button>
              <Button
                asChild
                size="sm"
                className="gap-1.5 bg-black text-white hover:bg-neutral-800 rounded-md shadow-xs h-8 font-medium"
              >
                <Link href="/products/create">
                  <Plus className="size-3.5" />
                  <span>Add Product</span>
                </Link>
              </Button>
            </div>
          </div>

          {/* View Tab Bar & Real Time Range Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200/80 pb-2">
            <div className="flex items-center gap-1">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                      isActive
                        ? "bg-white text-black border border-neutral-200/80 shadow-xs"
                        : "text-neutral-500 hover:text-black hover:bg-neutral-100/60"
                    }`}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex items-center gap-1 bg-neutral-100/80 p-0.5 rounded-md border border-neutral-200/60">
                {timeRanges.map((range) => {
                  const isActive = timeRange === range.value
                  return (
                    <button
                      key={range.value}
                      onClick={() => setTimeRange(range.value)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                        isActive
                          ? "bg-black text-white shadow-xs font-semibold"
                          : "text-neutral-500 hover:text-black hover:bg-neutral-200/60"
                      }`}
                    >
                      {range.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Real KPI Metrics Grid - 5 Cards including Real Stock Metric */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <MetricCard
              title="Total Revenue"
              value={isAnalyticsLoading ? "..." : metrics.totalRevenue.value}
              trend={metrics.totalRevenue.trend}
              trendType={metrics.totalRevenue.trendType as "up" | "down"}
              subtitle="Valid completed orders"
              chart={
                <MetricSparkline
                  data={metrics.totalRevenue.sparkline}
                  color="#10b981"
                  isFill={true}
                />
              }
            />

            <MetricCard
              title="Active Orders"
              value={isAnalyticsLoading ? "..." : metrics.activeOrders.value}
              trend={metrics.activeOrders.trend}
              trendType={metrics.activeOrders.trendType as "up" | "down"}
              subtitle="In database pipeline"
              chart={
                <MetricSparkline
                  data={metrics.activeOrders.sparkline}
                  color="#10b981"
                  isFill={false}
                />
              }
            />

            {/* REAL STOCK METRIC CARD */}
            <MetricCard
              title="Inventory Stock"
              value={isAnalyticsLoading ? "..." : stockInfo.value}
              trend={stockInfo.trend}
              trendType={stockInfo.trendType as "up" | "down" | "warning"}
              subtitle={`${stockInfo.totalSKUs} SKUs • Valued ${stockInfo.inventoryValue}`}
              chart={
                <MetricSparkline
                  data={stockInfo.sparkline}
                  color={stockInfo.lowStockCount > 0 ? "#f59e0b" : "#10b981"}
                  isFill={false}
                />
              }
            />

            <MetricCard
              title="Conversion Rate"
              value={isAnalyticsLoading ? "..." : metrics.conversionRate.value}
              trend={metrics.conversionRate.trend}
              trendType={metrics.conversionRate.trendType as "up" | "down"}
              subtitle="Orders / Sessions"
              chart={
                <MetricSparkline
                  data={metrics.conversionRate.sparkline}
                  color={metrics.conversionRate.trendType === "down" ? "#f43f5e" : "#10b981"}
                  isFill={false}
                />
              }
            />

            <MetricCard
              title="Avg. Order Value"
              value={isAnalyticsLoading ? "..." : metrics.avgOrderValue.value}
              trend={metrics.avgOrderValue.trend}
              trendType={metrics.avgOrderValue.trendType as "up" | "down"}
              subtitle="Revenue per order"
              chart={
                <MetricSparkline
                  data={metrics.avgOrderValue.sparkline}
                  color="#10b981"
                  isFill={false}
                />
              }
            />
          </div>

          {/* Quick Stock & Warehouse Health Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-neutral-200/80 rounded-md p-3 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="size-8 rounded-md bg-neutral-100 flex items-center justify-center shrink-0">
                <Boxes className="size-4 text-neutral-700" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-neutral-900">
                    Warehouse Inventory Health
                  </span>
                  <span className="text-[10px] bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.2 rounded border border-emerald-200/60">
                    {stockInfo.availabilityRate || "100%"} Available
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400">
                  {stockInfo.value} physical units across {stockInfo.totalSKUs} variants • Total valuation {stockInfo.inventoryValue}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {stockInfo.lowStockCount > 0 ? (
                <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200/60 px-2 py-1 rounded-md font-medium">
                  <AlertTriangle className="size-3.5" />
                  <span>{stockInfo.lowStockCount} SKUs Low Stock (&le; 10 units)</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-2 py-1 rounded-md font-medium">
                  <PackageCheck className="size-3.5" />
                  <span>All SKUs Optimally Stocked</span>
                </div>
              )}

              <Button
                variant="ghost"
                size="sm"
                asChild
                className="text-xs font-medium text-neutral-600 hover:text-black gap-1 h-7 px-2"
              >
                <Link href="/products">
                  <span>Manage Catalog</span>
                  <ArrowRight className="size-3" />
                </Link>
              </Button>
            </div>
          </div>

          {/* 100% Real Live Sales & Order Velocity Chart from Supabase */}
          <SalesVelocityChart
            data={realVelocityChart}
            isLoading={isAnalyticsLoading}
          />

          {/* Real Tables Grid */}
          <div className="grid gap-4 md:grid-cols-7 items-start">
            <RecentOrdersTable
              orders={formattedOrders}
              onViewAllClick={() => router.push("/orders")}
            />

            <TopSellingProducts
              products={formattedProducts}
              onReportClick={() => router.push("/products")}
            />
          </div>

          {/* Footer */}
          <footer className="mt-auto pt-6 flex items-center justify-between text-xs text-neutral-400 border-t border-neutral-200/60">
            <p>© {new Date().getFullYear()} Markline Enterprise Suite. All rights reserved.</p>
            <div className="flex gap-4">
              <a href="#" className="hover:text-neutral-900 transition-colors">Privacy</a>
              <a href="#" className="hover:text-neutral-900 transition-colors">Terms</a>
              <a href="#" className="hover:text-neutral-900 transition-colors">Documentation</a>
            </div>
          </footer>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
