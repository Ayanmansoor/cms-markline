"use client"

import React, { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  MoreHorizontal,
  Receipt,
  Package,
  ArrowRight,
  Hash,
  CreditCard,
  Activity,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Copy,
  Eye,
  CheckCircle2,
  Clock,
  Sparkles,
} from "lucide-react"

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

export function RecentOrdersTable({ orders, onViewAllClick }: RecentOrdersTableProps) {
  const router = useRouter()
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({})
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})

  const toggleGroup = (groupKey: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }))
  }

  const handleRowClick = (rawId?: string) => {
    if (rawId) {
      router.push(`/orders/${rawId}`)
    } else {
      router.push("/orders")
    }
  }

  const handleImageError = (orderId: string) => {
    setFailedImages((prev) => ({ ...prev, [orderId]: true }))
  }

  const copyOrderId = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    navigator.clipboard.writeText(id)
  }

  // Categorize orders into Caliber-style status groups
  const groups = {
    inProgress: {
      title: "In Progress / Processing",
      badge: "In Progress",
      bgClass: "bg-[#FEF9C3]/80 border-[#FDE047]/60 text-amber-900",
      pillClass: "bg-amber-100/90 text-amber-800",
      items: orders.filter((o) => {
        const s = o.status.toUpperCase()
        return s === "PROCESSING" || s === "IN_TRANSIT" || s === "SHIPPED"
      }),
    },
    pending: {
      title: "To Do / Action Required",
      badge: "Pending",
      bgClass: "bg-[#F0F9FF]/90 border-[#BAE6FD]/70 text-sky-900",
      pillClass: "bg-sky-100/90 text-sky-800",
      items: orders.filter((o) => {
        const s = o.status.toUpperCase()
        return s === "PENDING" || s === "CREATED" || s === "UNFULFILLED"
      }),
    },
    completed: {
      title: "Done / Completed",
      badge: "Fulfilled",
      bgClass: "bg-[#DCFCE7]/80 border-[#BBF7D0]/70 text-emerald-900",
      pillClass: "bg-emerald-100/90 text-emerald-800",
      items: orders.filter((o) => {
        const s = o.status.toUpperCase()
        return s === "PAID" || s === "DELIVERED" || s === "FULFILLED" || s === "DONE"
      }),
    },
  }

  // Fallback for orders not matching standard groups
  const otherItems = orders.filter((o) => {
    const s = o.status.toUpperCase()
    return !["PROCESSING", "IN_TRANSIT", "SHIPPED", "PENDING", "CREATED", "UNFULFILLED", "PAID", "DELIVERED", "FULFILLED", "DONE"].includes(s)
  })
  if (otherItems.length > 0) {
    groups.pending.items.push(...otherItems)
  }

  const getStatusBadge = (status: string) => {
    const s = status.toUpperCase()
    if (s === "PAID" || s === "DELIVERED" || s === "FULFILLED") {
      return <Badge variant="success">{status}</Badge>
    }
    if (s === "PENDING" || s === "PROCESSING") {
      return <Badge variant="info">{status}</Badge>
    }
    if (s === "CANCELED" || s === "CANCELLED" || s === "FAILED") {
      return <Badge variant="destructive">{status}</Badge>
    }
    return <Badge variant="secondary">{status}</Badge>
  }

  return (
    <Card className="md:col-span-4 rounded-md border border-neutral-200/80 bg-white shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between py-3 px-4 border-b border-neutral-100">
        <div className="flex items-center gap-2">
          <Receipt className="size-4 text-neutral-500" />
          <CardTitle className="text-xs font-semibold text-neutral-900">
            Recent Orders & Pipeline
          </CardTitle>
          <span className="text-[10px] bg-neutral-100 text-neutral-600 px-1.5 py-0.5 rounded font-mono font-medium">
            {orders.length}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onViewAllClick}
          className="text-xs font-medium text-neutral-500 hover:text-black gap-1 h-7 px-2 hover:bg-neutral-50 rounded-md"
        >
          <span>All Orders</span>
          <ArrowRight className="size-3" />
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-neutral-50/50 border-b border-neutral-100">
              <TableRow className="hover:bg-transparent border-none">
                <TableHead className="text-[11px] font-semibold text-neutral-400 h-9 px-4">
                  <div className="flex items-center gap-1.5">
                    <Hash className="size-3 text-neutral-400" />
                    <span>Order ID</span>
                  </div>
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-neutral-400 h-9">
                  <div className="flex items-center gap-1.5">
                    <Package className="size-3 text-neutral-400" />
                    <span>Product & Customer</span>
                  </div>
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-neutral-400 h-9 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <CreditCard className="size-3 text-neutral-400" />
                    <span>Total</span>
                  </div>
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-neutral-400 h-9">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-3 text-neutral-400" />
                    <span>Progress</span>
                  </div>
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-neutral-400 h-9 text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <Activity className="size-3 text-neutral-400" />
                    <span>Status</span>
                  </div>
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-neutral-400 h-9 text-right pr-4">
                  <div className="flex items-center justify-end gap-1.5">
                    <SlidersHorizontal className="size-3 text-neutral-400" />
                    <span>Actions</span>
                  </div>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-neutral-400">
                    No recent orders found.
                  </TableCell>
                </TableRow>
              ) : (
                Object.entries(groups).map(([key, group]) => {
                  if (group.items.length === 0) return null
                  const isCollapsed = collapsedGroups[key]

                  return (
                    <React.Fragment key={key}>
                      {/* Caliber Pastel Status Banner */}
                      <TableRow
                        onClick={() => toggleGroup(key)}
                        className={`border-y border-neutral-100 cursor-pointer select-none transition-colors hover:opacity-95 ${group.bgClass}`}
                      >
                        <TableCell colSpan={6} className="py-1.5 px-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              {isCollapsed ? (
                                <ChevronRight className="size-3.5 text-neutral-600" />
                              ) : (
                                <ChevronDown className="size-3.5 text-neutral-600" />
                              )}
                              <span className="text-xs font-semibold tracking-tight">
                                {group.title}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${group.pillClass}`}
                              >
                                {group.items.length}
                              </span>
                            </div>
                            <span className="text-[10px] opacity-60 font-medium">
                              {isCollapsed ? "Click to expand" : "Click to collapse"}
                            </span>
                          </div>
                        </TableCell>
                      </TableRow>

                      {/* Group Order Rows */}
                      {!isCollapsed &&
                        group.items.map((order, idx) => {
                          const hasImage = order.imgUrl && !failedImages[order.id]
                          const displayName = order.productName || "Markline Item"
                          const progress = order.progressPct || (key === "completed" ? 100 : key === "inProgress" ? 65 : 25)

                          return (
                            <TableRow
                              key={order.id}
                              onClick={() => handleRowClick(order.rawId)}
                              className="border-b border-neutral-100/80 last:border-0 hover:bg-neutral-50/60 transition-colors cursor-pointer"
                            >
                              <TableCell className="font-semibold text-neutral-900 hover:underline py-3 px-4 text-xs font-mono">
                                {order.id}
                              </TableCell>
                              <TableCell className="py-2.5">
                                <div className="flex items-center gap-2.5">
                                  <div className="size-7 rounded-md bg-neutral-100 border border-neutral-200/80 shrink-0 overflow-hidden flex items-center justify-center">
                                    {hasImage ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={order.imgUrl || undefined}
                                        alt={displayName}
                                        className="w-full h-full object-cover"
                                        onError={() => handleImageError(order.id)}
                                      />
                                    ) : (
                                      <Package className="size-3.5 text-neutral-400" />
                                    )}
                                  </div>
                                  <div className="flex flex-col min-w-0">
                                    <span className="font-medium text-neutral-800 text-xs truncate max-w-[160px]">
                                      {displayName}
                                    </span>
                                    <span className="text-[10px] text-neutral-400 truncate max-w-[140px]">
                                      {order.name}
                                    </span>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="font-semibold text-neutral-900 py-3 text-right text-xs">
                                {order.amount}
                              </TableCell>
                              <TableCell className="py-3">
                                <div className="flex items-center gap-2 max-w-[100px]">
                                  <div className="flex-1 h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-emerald-500 rounded-full transition-all"
                                      style={{ width: `${progress}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] font-mono font-medium text-neutral-400">
                                    {progress}%
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell className="py-3 text-center">
                                {getStatusBadge(order.status)}
                              </TableCell>
                              <TableCell
                                className="py-3 text-right pr-4"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon-xs"
                                      className="text-neutral-400 hover:text-black rounded-md"
                                    >
                                      <MoreHorizontal className="size-3.5" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent
                                    align="end"
                                    className="w-44 rounded-md shadow-lg border border-neutral-200/80 bg-white p-1"
                                  >
                                    <DropdownMenuItem
                                      onClick={() => handleRowClick(order.rawId)}
                                      className="text-xs flex items-center gap-2 rounded-md cursor-pointer"
                                    >
                                      <Eye className="size-3.5 text-neutral-400" />
                                      <span>View Order</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={(e) => copyOrderId(e, order.id)}
                                      className="text-xs flex items-center gap-2 rounded-md cursor-pointer"
                                    >
                                      <Copy className="size-3.5 text-neutral-400" />
                                      <span>Copy ID</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator className="bg-neutral-100" />
                                    <DropdownMenuItem
                                      onClick={() => router.push(`/orders/${order.rawId || order.id}`)}
                                      className="text-xs flex items-center gap-2 rounded-md cursor-pointer"
                                    >
                                      <ExternalLink className="size-3.5 text-neutral-400" />
                                      <span>Manage Status</span>
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                    </React.Fragment>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
