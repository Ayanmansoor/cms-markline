"use client"

import React, { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { ArrowRight } from "lucide-react"

export interface OrderItem {
  id: string
  rawId?: string
  name: string
  productName?: string
  amount: string
  status: string
  initials: string
  avatarBg: string
  avatarText: string
  imgUrl?: string | null
  progressPct?: number
}

interface RecentOrdersTableProps {
  orders: OrderItem[]
  onViewAllClick?: () => void
}

function getStatusDotClass(status: string): string {
  const s = status.toUpperCase()
  if (s === "DELIVERED" || s === "COMPLETED" || s === "PAID") return "bg-emerald-500"
  if (s === "SHIPPED" || s === "IN_TRANSIT" || s === "PROCESSING" || s === "CONFIRMED") return "bg-blue-500"
  if (s === "CANCELLED" || s === "FAILED") return "bg-rose-500"
  return "bg-amber-500"
}

function formatStatusLabel(status: string): string {
  return status
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function SegmentedMeter({ pct }: { pct: number }) {
  const filledTicks = Math.round((Math.min(100, Math.max(0, pct)) / 100) * 10)
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {Array.from({ length: 10 }).map((_, idx) => (
          <span
            key={idx}
            className={`h-3 w-1 rounded-[1px] ${
              idx < filledTicks ? "bg-emerald-600" : "bg-neutral-200"
            }`}
          />
        ))}
      </div>
      <span className="text-xs font-medium text-neutral-700 tabular-nums w-8 text-right">
        {pct}%
      </span>
    </div>
  )
}

export function RecentOrdersTable({ orders, onViewAllClick }: RecentOrdersTableProps) {
  const router = useRouter()
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({})

  const handleRowClick = (rawId?: string) => {
    if (rawId) {
      router.push(`/orders/${rawId}`)
    } else {
      router.push("/orders")
    }
  }

  return (
    <Card className="md:col-span-4 rounded-xl border border-neutral-200 bg-white shadow-none overflow-hidden">
      <CardHeader className="px-5 py-4 border-b border-neutral-200 flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="text-sm font-semibold text-neutral-900">
            Recent orders
          </CardTitle>
          <p className="text-xs text-neutral-500 mt-0.5">
            Latest storefront transactions and fulfillment progress
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onViewAllClick}
          className="h-8 px-3 rounded-lg text-xs font-medium text-neutral-700 border-neutral-200 hover:bg-neutral-50 gap-1.5 transition-colors"
        >
          <span>View all</span>
          <ArrowRight className="size-3.5 text-neutral-500" strokeWidth={1.5} />
        </Button>
      </CardHeader>

      <CardContent className="p-0">
        {orders.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No orders recorded yet
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-neutral-200 hover:bg-transparent">
                  <TableHead className="h-10 pl-5 text-xs font-medium text-neutral-500">
                    Customer
                  </TableHead>
                  <TableHead className="h-10 text-xs font-medium text-neutral-500">
                    Order
                  </TableHead>
                  <TableHead className="h-10 text-xs font-medium text-neutral-500">
                    Fulfillment
                  </TableHead>
                  <TableHead className="h-10 text-xs font-medium text-neutral-500">
                    Status
                  </TableHead>
                  <TableHead className="h-10 pr-5 text-xs font-medium text-neutral-500 text-right">
                    Amount
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => {
                  const pct = order.progressPct ?? 10
                  const showImg = order.imgUrl && !failedImages[order.id]
                  return (
                    <TableRow
                      key={order.rawId || order.id}
                      onClick={() => handleRowClick(order.rawId)}
                      className="border-b border-neutral-100 last:border-b-0 hover:bg-neutral-50/80 cursor-pointer transition-colors"
                    >
                      <TableCell className="py-3 pl-5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {showImg ? (
                            <img
                              src={order.imgUrl!}
                              alt={order.name}
                              onError={() =>
                                setFailedImages((prev) => ({ ...prev, [order.id]: true }))
                              }
                              className="size-7 rounded-full object-cover border border-neutral-200 shrink-0"
                            />
                          ) : (
                            <div
                              className={`size-7 rounded-full flex items-center justify-center text-[11px] font-medium shrink-0 border border-neutral-200/80 ${order.avatarBg} ${order.avatarText}`}
                            >
                              {order.initials}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-neutral-900 truncate max-w-[140px]">
                              {order.name}
                            </p>
                            <p className="text-xs text-neutral-500 truncate max-w-[140px]">
                              {order.productName || "Markline order"}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="py-3 font-mono text-xs text-neutral-600 tabular-nums whitespace-nowrap">
                        {order.id}
                      </TableCell>

                      <TableCell className="py-3">
                        <SegmentedMeter pct={pct} />
                      </TableCell>

                      <TableCell className="py-3">
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2 py-0.5 text-xs font-medium text-neutral-700 whitespace-nowrap">
                          <span className={`size-1.5 rounded-full ${getStatusDotClass(order.status)}`} />
                          {formatStatusLabel(order.status)}
                        </span>
                      </TableCell>

                      <TableCell className="py-3 pr-5 text-right text-[13px] font-medium text-neutral-900 tabular-nums whitespace-nowrap">
                        {order.amount}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
