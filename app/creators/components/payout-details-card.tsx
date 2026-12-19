"use client"

import React, { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Copy, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { creatorService } from "@/services/creator.service"
import type { PayoutDetailsView } from "@/lib/creator/payout-details"

async function copyText(value: string | null, label: string) {
  if (!value) return
  try {
    await navigator.clipboard.writeText(value)
    toast.success(`${label} copied`)
  } catch {
    toast.error(`Could not copy the ${label.toLowerCase()}`)
  }
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-[11px] font-medium text-muted-foreground">{label}</dt>
      <dd className="text-xs text-foreground break-all">{children}</dd>
    </div>
  )
}

/**
 * Masked payout details of one creator. "Show" fetches the full account number and PAN
 * (?reveal=1); they live in this component's state only, so they are gone once the page is left.
 */
export function PayoutDetailsCard({
  creatorId,
  onEdit,
}: {
  creatorId: string
  onEdit: () => void
}) {
  const queryClient = useQueryClient()
  const [revealed, setRevealed] = useState<PayoutDetailsView | null>(null)
  const [revealing, setRevealing] = useState(false)

  const { data, isLoading, error } = useQuery({
    queryKey: ["creator-payout", creatorId],
    queryFn: () => creatorService.getPayoutDetails(creatorId),
  })
  const saved = data?.details ?? null
  // A reveal belongs to the version it was fetched for; an edit hides it again.
  const full = revealed && saved && revealed.updated_at === saved.updated_at ? revealed : null
  const shown = full ?? saved

  const remove = useMutation({
    mutationFn: () => creatorService.deletePayoutDetails(creatorId),
    onSuccess: () => {
      setRevealed(null)
      toast.success("Payout details removed")
      queryClient.invalidateQueries({ queryKey: ["creator-payout", creatorId] })
    },
    onError: (err: Error) => toast.error(err?.message || "Failed to remove payout details"),
  })

  const reveal = async () => {
    setRevealing(true)
    try {
      const res = await creatorService.getPayoutDetails(creatorId, true)
      setRevealed(res.details)
    } catch (err) {
      toast.error((err as Error)?.message || "Failed to load payout details")
    } finally {
      setRevealing(false)
    }
  }

  const hasSecret = Boolean(saved?.has_account_number || saved?.has_pan)

  return (
    <Card className="bg-white border shadow-2xs" data-testid="payout-details-card">
      <CardHeader className="pb-3 border-b flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-sm font-semibold">Payout Details</CardTitle>
        {saved && (
          <div className="flex items-center gap-2">
            {hasSecret && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                disabled={revealing}
                onClick={() => (full ? setRevealed(null) : reveal())}
              >
                {full ? (
                  <EyeOff className="w-3.5 h-3.5 mr-1.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5 mr-1.5" />
                )}
                {full ? "Hide" : revealing ? "Loading..." : "Show"}
              </Button>
            )}
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onEdit}>
              <Pencil className="w-3.5 h-3.5 mr-1.5" />
              Edit
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs text-red-600 hover:text-red-700"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm("Remove this creator's payout details?")) remove.mutate()
              }}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              Remove
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="p-5">
        {isLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : error ? (
          <p className="text-xs text-red-700">
            Failed to load payout details: {(error as Error).message}
          </p>
        ) : !shown ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              No payout details yet. Add a bank account or UPI ID before paying commission.
            </p>
            <Button size="sm" className="h-8 text-xs" onClick={onEdit}>
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Add payout details
            </Button>
          </div>
        ) : (
          <dl className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <Row label="Method">{shown.payout_method === "bank" ? "Bank transfer" : "UPI"}</Row>
            {shown.payout_method === "bank" ? (
              <>
                <Row label="Account holder">{shown.account_holder_name}</Row>
                <Row label="Bank">{shown.bank_name}</Row>
                <Row label="Account number">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="font-mono" data-testid="payout-account-number">
                      {shown.account_number}
                    </span>
                    {full && (
                      <button
                        type="button"
                        aria-label="Copy account number"
                        className="text-muted-foreground hover:text-foreground"
                        onClick={() => copyText(full.account_number, "Account number")}
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </span>
                </Row>
                <Row label="IFSC">
                  <span className="font-mono">{shown.ifsc_code}</span>
                </Row>
              </>
            ) : (
              <Row label="UPI ID">
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-mono" data-testid="payout-upi-id">
                    {shown.upi_id}
                  </span>
                  <button
                    type="button"
                    aria-label="Copy UPI ID"
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() => copyText(shown.upi_id, "UPI ID")}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </span>
              </Row>
            )}
            <Row label="PAN">
              <span className="font-mono" data-testid="payout-pan">
                {shown.pan_number || "Not provided"}
              </span>
            </Row>
            <Row label="Last updated">
              {shown.updated_at ? new Date(shown.updated_at).toLocaleString("en-IN") : "-"}
            </Row>
          </dl>
        )}
      </CardContent>
    </Card>
  )
}
