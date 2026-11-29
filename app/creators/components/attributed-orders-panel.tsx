"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Combobox } from "@/components/ui/combobox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EmptyState } from "@/components/shared/empty-state"
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton"
import { ExternalLink } from "lucide-react"
import { creatorService } from "@/services/creator.service"
import { CommissionStatusBadge, formatINR } from "./creator-badges"

interface AttributedOrdersPanelProps {
  creatorId?: string
  initialData?: any
}

export function AttributedOrdersPanel({ creatorId, initialData }: AttributedOrdersPanelProps) {
  const [paymentStatus, setPaymentStatus] = useState("all")
  const [fulfillmentStatus, setFulfillmentStatus] = useState("all")
  const [returnStatus, setReturnStatus] = useState("all")
  const [referralLinkId, setReferralLinkId] = useState("all")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")

  const isDefaultFilter =
    paymentStatus === "all" &&
    fulfillmentStatus === "all" &&
    returnStatus === "all" &&
    referralLinkId === "all" &&
    !fromDate &&
    !toDate

  const { data: linksRes } = useQuery({
    queryKey: ["creator-referral-links-filter", creatorId],
    queryFn: () => creatorService.getReferralLinks({ creatorId }),
  })

  const { data, isLoading, error } = useQuery({
    queryKey: [
      "creator-attributed-orders",
      creatorId,
      referralLinkId,
      paymentStatus,
      fulfillmentStatus,
      returnStatus,
      fromDate,
      toDate,
    ],
    queryFn: () =>
      creatorService.getAttributedOrders({
        creatorId,
        referralLinkId,
        paymentStatus,
        fulfillmentStatus,
        returnStatus,
        from: fromDate || undefined,
        to: toDate || undefined,
      }),
    initialData: isDefaultFilter ? initialData : undefined,
  })

  const orders = data?.orders || []
  const links = linksRes?.links || []

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <Combobox
          searchable={false}
          value={paymentStatus}
          onValueChange={setPaymentStatus}
          className="w-[150px] h-8"
          options={[
            { value: "all", label: "All Payments" },
            { value: "PAID", label: "Paid" },
            { value: "PENDING", label: "Pending" },
            { value: "FAILED", label: "Failed" },
          ]}
        />

        <Combobox
          searchable={false}
          value={fulfillmentStatus}
          onValueChange={setFulfillmentStatus}
          className="w-[155px] h-8"
          options={[
            { value: "all", label: "All Fulfillment" },
            { value: "Pending", label: "Pending" },
            { value: "Shipped", label: "Shipped" },
            { value: "Delivered", label: "Delivered" },
            { value: "Cancelled", label: "Cancelled" },
          ]}
        />

        <Combobox
          searchable={false}
          value={returnStatus}
          onValueChange={setReturnStatus}
          className="w-[150px] h-8"
          options={[
            { value: "all", label: "All Returns" },
            { value: "none", label: "None" },
            { value: "return_initiated", label: "Return Initiated" },
            { value: "returned", label: "Returned" },
          ]}
        />

        <Combobox
          value={referralLinkId}
          onValueChange={setReferralLinkId}
          placeholder="Referral Link"
          searchPlaceholder="Search referral code..."
          className="w-[175px] h-8"
          options={[
            { value: "all", label: "All Referral Links" },
            ...links.map((l: any) => ({
              value: l.id,
              label: l.referral_code,
            })),
          ]}
        />

        <Input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="h-8 text-xs w-[135px] bg-white"
        />
        <Input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="h-8 text-xs w-[135px] bg-white"
        />
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {(error as Error).message}
        </div>
      )}

      {isLoading ? (
        <TableLoadingSkeleton rows={5} columns={7} />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No attributed orders"
          description="Orders placed through creator referral links will appear here."
        />
      ) : (
        <Card className="bg-white border rounded-xl overflow-hidden shadow-2xs">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="text-xs font-semibold">Order ID</TableHead>
                    <TableHead className="text-xs font-semibold">Date</TableHead>
                    {!creatorId && <TableHead className="text-xs font-semibold">Creator</TableHead>}
                    <TableHead className="text-xs font-semibold">Referral Link</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Order Total</TableHead>
                    <TableHead className="text-xs font-semibold">Payment</TableHead>
                    <TableHead className="text-xs font-semibold">Fulfillment</TableHead>
                    <TableHead className="text-xs font-semibold">Return / Refund</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Commission</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((row: any) => {
                    const o = row.orders || {}
                    return (
                      <TableRow key={row.id} className="text-xs hover:bg-muted/30">
                        <TableCell className="font-mono font-semibold">
                          <Link
                            href={`/orders/${row.order_id}`}
                            className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                          >
                            #{String(row.order_id).slice(0, 8)}
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </TableCell>
                        <TableCell className="text-muted-foreground whitespace-nowrap">
                          {row.attributed_at
                            ? new Date(row.attributed_at).toLocaleDateString()
                            : "—"}
                        </TableCell>
                        {!creatorId && (
                          <TableCell className="font-semibold">
                            {row.creators?.full_name || "—"}
                          </TableCell>
                        )}
                        <TableCell className="font-mono font-semibold">
                          {row.creator_referral_links?.referral_code || "—"}
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {formatINR(o.grand_total)}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-0.5">
                            <span className="text-[11px] font-medium block">
                              {o.payment_method || "—"}
                            </span>
                            <Badge variant="outline" className="text-[10px]">
                              {o.payment_status || "—"}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {o.fulfillment_status || "Pending"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-[11px] text-muted-foreground">
                          <div>Ret: {o.return_status || "None"}</div>
                          <div>Ref: {o.refund_status || "None"}</div>
                        </TableCell>
                        <TableCell className="text-right">
                          {row.commission ? (
                            <div className="flex flex-col items-end gap-1">
                              <span className="font-semibold">
                                {formatINR(row.commission.commission_amount)}
                              </span>
                              <CommissionStatusBadge status={row.commission.status} />
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

