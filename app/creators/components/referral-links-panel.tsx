"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Combobox } from "@/components/ui/combobox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EmptyState } from "@/components/shared/empty-state"
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton"
import { DeleteConfirmDialog } from "@/components/shared/delete-confirm-dialog"
import { Plus, Search, Link2, Pencil, ExternalLink, Trash2, Eye } from "lucide-react"
import { creatorService } from "@/services/creator.service"
import { formatINR } from "./creator-badges"
import { buildStorefrontProductBaseUrl } from "@/lib/validations/creator"
import { CreateReferralLinkDialog } from "./create-referral-link-dialog"
import { EditReferralLinkDialog } from "./edit-referral-link-dialog"
import { CouponStatusBadge } from "./audience-coupon-selector"
import { formatCouponDiscountLabel, getCouponLifecycleStatus } from "@/lib/creator/coupon"

interface ReferralLinksPanelProps {
  creatorId?: string
  initialData?: any
}

export function ReferralLinksPanel({ creatorId, initialData }: ReferralLinksPanelProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState("all")
  const [search, setSearch] = useState("")
  const [createOpen, setCreateOpen] = useState(false)
  const [editingLink, setEditingLink] = useState<any | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; code: string } | null>(null)

  const isDefaultFilter = statusFilter === "all" && search === ""

  const { data, isLoading, error } = useQuery({
    queryKey: ["creator-referral-links", creatorId, statusFilter, search],
    queryFn: () =>
      creatorService.getReferralLinks({ creatorId, status: statusFilter, search }),
    initialData: isDefaultFilter ? initialData : undefined,
  })

  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      creatorService.updateReferralLink(id, { is_active }),
    onSuccess: (_, { is_active }) => {
      toast.success(`Referral link ${is_active ? "activated" : "deactivated"}`)
      queryClient.invalidateQueries({ queryKey: ["creator-referral-links"] })
      if (creatorId) queryClient.invalidateQueries({ queryKey: ["creator", creatorId] })
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update link"),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => creatorService.deleteReferralLink(id),
    onSuccess: () => {
      toast.success("Referral link deleted")
      queryClient.invalidateQueries({ queryKey: ["creator-referral-links"] })
      queryClient.invalidateQueries({ queryKey: ["creator-assignments-filter"] })
      if (creatorId) queryClient.invalidateQueries({ queryKey: ["creator", creatorId] })
      queryClient.invalidateQueries({ queryKey: ["creator-overview"] })
      setDeleteTarget(null)
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete referral link"),
  })

  const buildReferralUrl = (l: any) => {
    if (l.destination_url) {
      return l.destination_url
    }
    const productSlug = l.creator_product_assignments?.product?.slug
    return buildStorefrontProductBaseUrl(productSlug)
  }

  const links = data?.links || []

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, creator, product..."
              className="pl-8 h-8 text-xs bg-white"
            />
          </div>
          <Combobox
            searchable={false}
            value={statusFilter}
            onValueChange={setStatusFilter}
            className="w-[140px] h-8"
            options={[
              { value: "all", label: "All Links" },
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
          />
        </div>

        <Button
          size="sm"
          onClick={() => setCreateOpen(true)}
          className="h-8 text-xs"
        >
          <Plus className="w-3.5 h-3.5 mr-1.5" />
          Generate Referral Link
        </Button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {(error as Error).message}
        </div>
      )}

      {isLoading ? (
        <TableLoadingSkeleton rows={5} columns={8} />
      ) : links.length === 0 ? (
        <EmptyState
          title="No referral links yet"
          description="Assign a product first, then generate a unique referral link for that assignment."
          actionLabel="Generate Referral Link"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <Card className="bg-white border rounded-xl overflow-hidden shadow-2xs">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="text-xs font-semibold">
                      {creatorId ? "Product" : "Creator & Product"}
                    </TableHead>
                    <TableHead className="text-xs font-semibold">Referral Link</TableHead>
                    <TableHead className="text-xs font-semibold">Audience Coupon</TableHead>
                    <TableHead className="text-xs font-semibold">Commission</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Clicks / Orders</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {links.map((l: any) => {
                    const fullUrl = buildReferralUrl(l)
                    const assign = l.creator_product_assignments
                    const couponStatus = l.audience_coupon
                      ? l.audience_coupon.status || getCouponLifecycleStatus(l.audience_coupon)
                      : null
                    return (
                      <TableRow
                        key={l.id}
                        onClick={() => router.push(`/creators/referral-links/${l.id}`)}
                        className="text-xs hover:bg-muted/30 cursor-pointer"
                      >
                        <TableCell>
                          <div className="max-w-[200px] min-w-0">
                            {!creatorId && (
                              <div className="font-semibold text-foreground truncate">
                                {assign?.creators?.full_name || "—"}
                              </div>
                            )}
                            <div
                              className="text-xs text-muted-foreground truncate"
                              title={assign?.product?.name || ""}
                            >
                              {assign?.product?.name || "—"}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-foreground">
                              <Link2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                              {l.referral_code}
                            </span>
                            <a
                              href={fullUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={fullUrl}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline shrink-0"
                            >
                              <span>Open</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </TableCell>
                        <TableCell>
                          {l.audience_coupon ? (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-semibold text-foreground">
                                {l.audience_coupon.code}
                              </span>
                              <span className="text-[11px] text-muted-foreground">
                                {l.audience_coupon.discount_label ||
                                  formatCouponDiscountLabel(l.audience_coupon)}
                              </span>
                              {couponStatus && couponStatus !== "active" && (
                                <CouponStatusBadge status={couponStatus} />
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">None</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="font-semibold text-foreground">
                            {l.commission_type === "percentage"
                              ? `${l.commission_value}%`
                              : formatINR(l.commission_value)}
                          </span>
                          <span className="text-[11px] text-muted-foreground ml-1">
                            · {l.attribution_days || 30}d
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums whitespace-nowrap">
                          {l.clicksCount || 0} / {l.ordersCount || 0}
                        </TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={l.is_active === true}
                              onCheckedChange={(checked) =>
                                toggleMutation.mutate({ id: l.id, is_active: checked })
                              }
                            />
                            <span className="text-[11px] font-medium">
                              {l.is_active ? "Active" : "Inactive"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            <Link href={`/creators/referral-links/${l.id}`}>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                title="View Link Performance"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </Button>
                            </Link>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              onClick={() => setEditingLink(l)}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50"
                              onClick={() => setDeleteTarget({ id: l.id, code: l.referral_code })}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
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

      {/* Separate Create & Edit Form Components */}
      <CreateReferralLinkDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        creatorId={creatorId}
      />
      <EditReferralLinkDialog
        link={editingLink}
        onClose={() => setEditingLink(null)}
        creatorId={creatorId}
      />
      <DeleteConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        itemName={deleteTarget?.code}
        isPending={deleteMutation.isPending}
      />
    </div>
  )
}
