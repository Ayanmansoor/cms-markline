"use client"

import React, { useState, useEffect } from "react"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Combobox } from "@/components/ui/combobox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton"
import { ExternalLink, Search, CheckCircle2, Wallet, XCircle, RotateCcw } from "lucide-react"
import { creatorService } from "@/services/creator.service"
import { isCodOrder } from "@/lib/orderRules"
import { CommissionStatusBadge, formatINR } from "./creator-badges"

const commissionActionFormSchema = z
  .object({
    action: z.enum(["approve", "reject", "mark_paid", "reverse", "hold"]),
    notes: z.string().trim().max(1000).optional(),
    cod_remittance_confirmed: z.boolean(),
  })
  .refine(
    (data) =>
      !(
        (data.action === "reject" || data.action === "reverse") &&
        (!data.notes || data.notes.length === 0)
      ),
    {
      message: "A reason is required when rejecting or reversing a commission",
      path: ["notes"],
    }
  )

type CommissionActionFormValues = z.infer<typeof commissionActionFormSchema>

interface CommissionsPanelProps {
  creatorId?: string
  initialData?: any
}

export function CommissionsPanel({ creatorId, initialData }: CommissionsPanelProps) {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState("all")
  const [search, setSearch] = useState("")

  const [actionTarget, setActionTarget] = useState<{
    commission: any
    action: "approve" | "reject" | "mark_paid" | "reverse" | "hold"
  } | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CommissionActionFormValues>({
    resolver: zodResolver(commissionActionFormSchema),
    defaultValues: {
      action: "approve",
      notes: "",
      cod_remittance_confirmed: false,
    },
  })

  useEffect(() => {
    if (actionTarget) {
      reset({
        action: actionTarget.action,
        notes: "",
        cod_remittance_confirmed: false,
      })
    }
  }, [actionTarget, reset])

  const codRemittanceConfirmed = watch("cod_remittance_confirmed")
  const isDefaultFilter = statusFilter === "all" && search === ""

  const { data, isLoading, error } = useQuery({
    queryKey: ["creator-commissions", creatorId, statusFilter, search],
    queryFn: () => creatorService.getCommissions({ creatorId, status: statusFilter, search }),
    initialData: isDefaultFilter ? initialData : undefined,
  })

  const mutation = useMutation({
    mutationFn: (values: CommissionActionFormValues) => {
      if (!actionTarget) throw new Error("No action target")
      return creatorService.updateCommissionAction(actionTarget.commission.id, {
        action: values.action,
        notes: values.notes,
        cod_remittance_confirmed: values.cod_remittance_confirmed,
      })
    },
    onSuccess: () => {
      toast.success("Commission status updated")
      queryClient.invalidateQueries({ queryKey: ["creator-commissions"] })
      queryClient.invalidateQueries({ queryKey: ["creator-attributed-orders"] })
      queryClient.invalidateQueries({ queryKey: ["creator-overview"] })
      if (creatorId) queryClient.invalidateQueries({ queryKey: ["creator", creatorId] })
      setActionTarget(null)
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update commission"),
  })

  const commissions = data?.commissions || []

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, creator, code..."
            className="pl-8 h-8 text-xs bg-white"
          />
        </div>

        <Combobox
          searchable={false}
          value={statusFilter}
          onValueChange={setStatusFilter}
          className="w-[155px] h-8"
          options={[
            { value: "all", label: "All Statuses" },
            { value: "pending", label: "Pending" },
            { value: "on_hold", label: "On Hold" },
            { value: "approved", label: "Approved" },
            { value: "paid", label: "Paid" },
            { value: "rejected", label: "Rejected" },
            { value: "reversed", label: "Reversed" },
          ]}
        />
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {(error as Error).message}
        </div>
      )}

      {isLoading ? (
        <TableLoadingSkeleton rows={5} columns={8} />
      ) : commissions.length === 0 ? (
        <EmptyState
          title="No commissions found"
          description="Commissions are automatically calculated when orders are attributed."
        />
      ) : (
        <Card className="bg-white border rounded-xl overflow-hidden shadow-2xs">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="text-xs font-semibold">Order ID</TableHead>
                    {!creatorId && <TableHead className="text-xs font-semibold">Creator</TableHead>}
                    <TableHead className="text-xs font-semibold text-right">Base</TableHead>
                    <TableHead className="text-xs font-semibold">Rate</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Commission</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                    <TableHead className="text-xs font-semibold">Dates & Eligibility</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {commissions.map((c: any) => (
                    <TableRow key={c.id} className="text-xs hover:bg-muted/30">
                      <TableCell className="font-mono font-semibold">
                        <Link
                          href={`/orders/${c.order_id}`}
                          className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                        >
                          #{String(c.order_id).slice(0, 8)}
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                        <div className="text-[10px] text-muted-foreground">
                          {c.orders?.payment_method || "—"} • {c.orders?.fulfillment_status || "—"}
                        </div>
                      </TableCell>
                      {!creatorId && (
                        <TableCell className="font-semibold">
                          {c.creators?.full_name || "—"}
                        </TableCell>
                      )}
                      <TableCell className="text-right">{formatINR(c.commission_base)}</TableCell>
                      <TableCell>
                        {c.commission_type === "percentage"
                          ? `${c.commission_rate}%`
                          : `${formatINR(c.commission_rate)} fixed`}
                      </TableCell>
                      <TableCell className="text-right font-bold">
                        {formatINR(c.commission_amount)}
                      </TableCell>
                      <TableCell>
                        <CommissionStatusBadge status={c.status} />
                      </TableCell>
                      <TableCell className="text-[11px] text-muted-foreground space-y-0.5 max-w-[220px]">
                        {c.eligible_at && (
                          <div>Eligible: {new Date(c.eligible_at).toLocaleDateString()}</div>
                        )}
                        {c.approved_at && (
                          <div>Approved: {new Date(c.approved_at).toLocaleDateString()}</div>
                        )}
                        {c.paid_at && (
                          <div>Paid: {new Date(c.paid_at).toLocaleDateString()}</div>
                        )}
                        {c.status === "pending" && c.eligibility?.reason && (
                          <div className="text-[10px] text-amber-700">{c.eligibility.reason}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {(c.status === "pending" || c.status === "on_hold") && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px] px-2"
                                onClick={() => setActionTarget({ commission: c, action: "approve" })}
                              >
                                <CheckCircle2 className="w-3 h-3 mr-1" /> Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-[11px] px-2 text-red-600"
                                onClick={() => setActionTarget({ commission: c, action: "reject" })}
                              >
                                <XCircle className="w-3 h-3" />
                              </Button>
                            </>
                          )}
                          {c.status === "approved" && (
                            <>
                              <Button
                                size="sm"
                                className="h-7 text-[11px] px-2"
                                onClick={() => setActionTarget({ commission: c, action: "mark_paid" })}
                              >
                                <Wallet className="w-3 h-3 mr-1" /> Mark Paid
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-[11px] px-2 text-rose-600"
                                onClick={() => setActionTarget({ commission: c, action: "reverse" })}
                              >
                                <RotateCcw className="w-3 h-3" />
                              </Button>
                            </>
                          )}
                          {c.status === "paid" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-[11px] px-2 text-rose-600"
                              onClick={() => setActionTarget({ commission: c, action: "reverse" })}
                            >
                              <RotateCcw className="w-3 h-3 mr-1" /> Reverse
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Commission Action Dialog */}
      <Dialog open={!!actionTarget} onOpenChange={(open) => !open && setActionTarget(null)}>
        <DialogContent
          onInteractOutside={(e) => e.preventDefault()}
          className="sm:max-w-md bg-white border rounded-xl"
        >
          <DialogHeader>
            <DialogTitle className="text-base font-bold capitalize">
              {actionTarget?.action.replace("_", " ")} Commission
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Order #{String(actionTarget?.commission?.order_id || "").slice(0, 8)} •{" "}
              {formatINR(actionTarget?.commission?.commission_amount)}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit((data) => mutation.mutate(data))}
            className="space-y-3 py-2"
          >
            {/* COD money already marked received on the order (payment PAID) needs no extra confirmation. */}
            {actionTarget?.action === "approve" &&
              actionTarget.commission?.orders &&
              isCodOrder(actionTarget.commission.orders) &&
              String(actionTarget.commission.orders.payment_status || "").toUpperCase() !== "PAID" && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <Checkbox
                    id="cod-remit"
                    checked={codRemittanceConfirmed}
                    onCheckedChange={(v) => setValue("cod_remittance_confirmed", v === true)}
                  />
                  <Label htmlFor="cod-remit" className="text-xs leading-snug cursor-pointer">
                    Confirm Shiprocket COD remittance has been received by Markline for this order.
                  </Label>
                </div>
              )}

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Notes / Reason{" "}
                {(actionTarget?.action === "reject" || actionTarget?.action === "reverse") && "*"}
              </Label>
              <Textarea
                {...register("notes")}
                placeholder="Add audit note, payout reference (UTR), or rejection/reversal reason..."
                className="w-full text-xs min-h-[75px]"
              />
              {errors.notes && (
                <p className="text-[11px] text-red-600">{errors.notes.message}</p>
              )}
            </div>

            {actionTarget?.commission?.notes && (
              <div className="p-2.5 rounded-lg bg-slate-50 border text-[11px] text-muted-foreground whitespace-pre-wrap">
                <span className="font-semibold text-foreground block mb-1">History:</span>
                {actionTarget.commission.notes}
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActionTarget(null)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={mutation.isPending}
                className="h-8 text-xs"
              >
                {mutation.isPending ? "Updating..." : "Confirm"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

