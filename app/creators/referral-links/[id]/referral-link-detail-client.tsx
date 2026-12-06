"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  ArrowLeft,
  ExternalLink,
  Link2,
  Pencil,
  UserCheck,
  UserX,
} from "lucide-react"
import { buildStorefrontProductBaseUrl } from "@/lib/validations/creator"
import {
  CommissionStatusBadge,
  CreatorStatusBadge,
  formatINR,
} from "../../components/creator-badges"
import { EditReferralLinkDialog } from "../../components/edit-referral-link-dialog"
import { CouponStatusBadge } from "../../components/audience-coupon-selector"
import { formatCouponDiscountLabel, getCouponLifecycleStatus } from "@/lib/creator/coupon"

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value))
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value))
}

interface ReferralLinkDetailClientProps {
  initialData: {
    link: any
    stats: {
      totalClicks: number
      uniqueVisitors: number
      loggedInVisits: number
      guestVisits: number
      attributedOrders: number
      conversionRate: number
      generatedRevenue: number
      pendingCommission: number
      approvedCommission: number
      paidCommission: number
    }
    clicks: any[]
    attributions: any[]
    commissions: any[]
  }
}

export function ReferralLinkDetailClient({
  initialData,
}: ReferralLinkDetailClientProps) {
  const router = useRouter()
  const [editOpen, setEditOpen] = useState(false)

  const { link, stats, clicks, attributions, commissions } = initialData
  const assign = link.creator_product_assignments
  const creator = assign?.creators
  const product = assign?.product
  const variant = assign?.product_variants
  const fullUrl =
    link.destination_url || buildStorefrontProductBaseUrl(product?.slug)

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-white flex flex-col h-screen overflow-hidden">
        <SiteHeader />
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 bg-background">
          {/* Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b">
            <div className="flex items-center gap-3">
              <Link href="/creators/referral-links">
                <Button variant="outline" size="icon" className="h-8 w-8">
                  <ArrowLeft className="w-4 h-4" />
                </Button>
              </Link>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl font-bold tracking-tight text-foreground font-mono flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 text-muted-foreground" />
                    {link.referral_code}
                  </h1>
                  <Badge
                    variant="outline"
                    className={
                      link.is_active
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200/80 text-[11px] font-semibold"
                        : "bg-slate-100 text-slate-600 border-slate-200 text-[11px] font-semibold"
                    }
                  >
                    {link.is_active ? "Active" : "Inactive"}
                  </Badge>
                  <Badge variant="outline" className="text-[11px] font-semibold">
                    {link.commission_type === "percentage"
                      ? `${link.commission_value}%`
                      : `${formatINR(link.commission_value)} fixed`}
                  </Badge>
                  <Badge variant="outline" className="text-[11px]">
                    {link.attribution_days || 30}d window
                  </Badge>
                </div>
                <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground mt-1">
                  {creator && (
                    <span>
                      Creator:{" "}
                      <Link
                        href={`/creators/${creator.id}`}
                        className="font-medium text-foreground hover:underline"
                      >
                        {creator.full_name}
                      </Link>
                    </span>
                  )}
                  {product && (
                    <>
                      <span>•</span>
                      <span className="truncate max-w-[260px]" title={product.name}>
                        Product: <span className="font-medium text-foreground">{product.name}</span>
                        {variant?.sku ? ` (${variant.sku})` : ""}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <a href={fullUrl} target="_blank" rel="noopener noreferrer">
                <Button size="sm" variant="outline" className="h-8 text-xs">
                  <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                  Open Link
                </Button>
              </a>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setEditOpen(true)}
                className="h-8 text-xs"
              >
                <Pencil className="w-3.5 h-3.5 mr-1.5" />
                Edit Link
              </Button>
            </div>
          </div>

          {/* Destination URL bar */}
          <Card className="bg-white border shadow-2xs">
            <CardContent className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-muted-foreground">
                  Destination URL
                </div>
                <a
                  href={fullUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-600 hover:underline font-mono break-all"
                >
                  {fullUrl}
                </a>
              </div>
              {creator && <CreatorStatusBadge status={creator.status} />}
            </CardContent>
          </Card>

          {/* Audience Coupon Card */}
          <Card className="bg-white border shadow-2xs">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {link.audience_coupon ? (
                <>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-muted-foreground">
                        Audience Coupon:
                      </span>
                      <span className="font-mono text-xs font-bold text-foreground">
                        {link.audience_coupon.code}
                      </span>
                      <span className="text-xs font-semibold text-emerald-700">
                        {link.audience_coupon.discount_label ||
                          formatCouponDiscountLabel(link.audience_coupon)}
                      </span>
                      <CouponStatusBadge
                        status={
                          link.audience_coupon.status ||
                          getCouponLifecycleStatus(link.audience_coupon)
                        }
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {link.audience_coupon.title || "Audience Offer"} • Min order ₹
                      {Number(link.audience_coupon.minimum_order_amount || 0)} •{" "}
                      {link.audience_coupon.maximum_discount_amount
                        ? `Max discount ₹${link.audience_coupon.maximum_discount_amount}`
                        : "No max cap"}{" "}
                      •{" "}
                      {link.audience_coupon.expires_at
                        ? `Expires ${formatDate(link.audience_coupon.expires_at)}`
                        : "No expiry"}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditOpen(true)}
                    className="h-8 text-xs shrink-0"
                  >
                    Change / Remove Coupon
                  </Button>
                </>
              ) : (
                <div className="flex items-center justify-between w-full gap-3">
                  <span className="text-xs text-muted-foreground">
                    No audience coupon assigned
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditOpen(true)}
                    className="h-8 text-xs"
                  >
                    Assign Coupon
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Total Clicks", value: stats.totalClicks },
              { label: "Unique Visitors", value: stats.uniqueVisitors },
              {
                label: "Logged-in / Guest Visits",
                value: `${stats.loggedInVisits} / ${stats.guestVisits}`,
              },
              { label: "Attributed Orders", value: stats.attributedOrders },
              { label: "Conversion Rate", value: `${stats.conversionRate}%` },
              { label: "Generated Revenue", value: formatINR(stats.generatedRevenue) },
              { label: "Pending Commission", value: formatINR(stats.pendingCommission) },
              {
                label: "Approved / Paid Commission",
                value: formatINR(stats.approvedCommission + stats.paidCommission),
              },
            ].map((k) => (
              <Card key={k.label} className="bg-white border shadow-2xs">
                <CardContent className="p-4">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {k.label}
                  </span>
                  <div className="text-lg font-bold mt-1">{k.value}</div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Performance Tabs */}
          <Tabs defaultValue="clicks" className="space-y-4">
            <TabsList className="bg-white border h-9 p-1">
              <TabsTrigger value="clicks" className="text-xs">
                Clicks & Visits ({stats.totalClicks})
              </TabsTrigger>
              <TabsTrigger value="orders" className="text-xs">
                Attributed Orders ({stats.attributedOrders})
              </TabsTrigger>
              <TabsTrigger value="commissions" className="text-xs">
                Commissions ({commissions.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="clicks">
              <Card className="bg-white border shadow-2xs">
                <CardContent className="p-0">
                  {clicks.length === 0 ? (
                    <div className="p-8 text-center text-xs text-muted-foreground">
                      No clicks recorded for this referral link yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/30">
                            <TableHead className="text-xs font-semibold">Clicked At</TableHead>
                            <TableHead className="text-xs font-semibold">Visitor</TableHead>
                            <TableHead className="text-xs font-semibold">Landing URL</TableHead>
                            <TableHead className="text-xs font-semibold">Expires At</TableHead>
                            <TableHead className="text-xs font-semibold">Visitor Hash</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {clicks.map((c) => (
                            <TableRow key={c.id} className="text-xs hover:bg-muted/30">
                              <TableCell className="whitespace-nowrap">
                                {formatDateTime(c.clicked_at)}
                              </TableCell>
                              <TableCell>
                                {c.user_id ? (
                                  <Badge
                                    variant="outline"
                                    className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[11px] gap-1"
                                  >
                                    <UserCheck className="w-3 h-3" />
                                    Logged-in
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="bg-slate-50 text-slate-600 border-slate-200 text-[11px] gap-1"
                                  >
                                    <UserX className="w-3 h-3" />
                                    Guest
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="max-w-[260px]">
                                <span
                                  className="block truncate text-muted-foreground"
                                  title={c.landing_url || ""}
                                >
                                  {c.landing_url || "—"}
                                </span>
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-muted-foreground">
                                {formatDate(c.expires_at)}
                              </TableCell>
                              <TableCell className="font-mono text-[11px] text-muted-foreground">
                                {c.visitor_token_hash?.slice(0, 12)}...
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="orders">
              <Card className="bg-white border shadow-2xs">
                <CardContent className="p-0">
                  {attributions.length === 0 ? (
                    <div className="p-8 text-center text-xs text-muted-foreground">
                      No attributed orders for this referral link yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/30">
                            <TableHead className="text-xs font-semibold">Order</TableHead>
                            <TableHead className="text-xs font-semibold">Attributed At</TableHead>
                            <TableHead className="text-xs font-semibold text-right">
                              Net Revenue
                            </TableHead>
                            <TableHead className="text-xs font-semibold">Fulfillment</TableHead>
                            <TableHead className="text-xs font-semibold">Payment</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {attributions.map((a) => {
                            const order = a.orders
                            const netRevenue = order
                              ? Math.max(
                                  0,
                                  Number(order.subtotal || 0) -
                                    Number(order.discount_amount || 0)
                                )
                              : 0
                            return (
                              <TableRow key={a.id} className="text-xs hover:bg-muted/30">
                                <TableCell className="font-mono font-semibold">
                                  <Link
                                    href={`/orders/${a.order_id}`}
                                    className="text-blue-600 hover:underline"
                                  >
                                    {a.order_id.slice(0, 8)}
                                  </Link>
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-muted-foreground">
                                  {formatDateTime(a.attributed_at)}
                                </TableCell>
                                <TableCell className="text-right font-medium">
                                  {formatINR(netRevenue)}
                                </TableCell>
                                <TableCell className="capitalize">
                                  {order?.fulfillment_status || "—"}
                                </TableCell>
                                <TableCell className="capitalize">
                                  {order?.payment_status || "—"}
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
            </TabsContent>

            <TabsContent value="commissions">
              <Card className="bg-white border shadow-2xs">
                <CardContent className="p-0">
                  {commissions.length === 0 ? (
                    <div className="p-8 text-center text-xs text-muted-foreground">
                      No commissions recorded for this referral link yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/30">
                            <TableHead className="text-xs font-semibold">Order ID</TableHead>
                            <TableHead className="text-xs font-semibold text-right">Base</TableHead>
                            <TableHead className="text-xs font-semibold">Rate</TableHead>
                            <TableHead className="text-xs font-semibold text-right">
                              Commission
                            </TableHead>
                            <TableHead className="text-xs font-semibold">Status</TableHead>
                            <TableHead className="text-xs font-semibold">Created</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {commissions.map((c) => (
                            <TableRow key={c.id} className="text-xs hover:bg-muted/30">
                              <TableCell className="font-mono">
                                <Link
                                  href={`/orders/${c.order_id}`}
                                  className="text-blue-600 hover:underline"
                                >
                                  {c.order_id.slice(0, 8)}
                                </Link>
                              </TableCell>
                              <TableCell className="text-right">
                                {formatINR(c.commission_base)}
                              </TableCell>
                              <TableCell>
                                {c.commission_type === "percentage"
                                  ? `${c.commission_rate}%`
                                  : `${formatINR(c.commission_rate)} fixed`}
                              </TableCell>
                              <TableCell className="text-right font-semibold">
                                {formatINR(c.commission_amount)}
                              </TableCell>
                              <TableCell>
                                <CommissionStatusBadge status={c.status} />
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-muted-foreground">
                                {formatDate(c.created_at)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </SidebarInset>

      <EditReferralLinkDialog
        link={editOpen ? link : null}
        onClose={() => {
          setEditOpen(false)
          router.refresh()
        }}
        creatorId={creator?.id}
      />
    </SidebarProvider>
  )
}

