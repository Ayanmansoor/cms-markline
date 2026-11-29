"use client"

import React, { useState, useEffect } from "react"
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
import { Plus, Search, Truck, CheckCircle2, XCircle, Package } from "lucide-react"
import { creatorService } from "@/services/creator.service"
import { parseImageUrl } from "@/lib/utils"
import { AssignmentStatusBadge } from "./creator-badges"

const assignmentFormSchema = z.object({
  creator_id: z.string().min(1, "Creator is required"),
  product_id: z.string().min(1, "Product is required"),
  variant_id: z.string().min(1, "Variant is required"),
  quantity: z.number().int().min(1, "Quantity must be at least 1").max(1000, "Max quantity is 1000"),
  notes: z.string().max(1000).optional(),
})

type AssignmentFormValues = z.infer<typeof assignmentFormSchema>

interface AssignmentsPanelProps {
  creatorId?: string
  initialData?: any
}

function formatColorNames(colors: any): string {
  if (!colors) return ""
  const arr = Array.isArray(colors) ? colors : [colors]
  return arr
    .map((item) => {
      if (!item) return ""
      if (typeof item === "object") return item.name || item.label || ""
      if (typeof item === "string") {
        const trimmed = item.trim()
        if (trimmed.startsWith("{")) {
          try {
            const parsed = JSON.parse(trimmed)
            return parsed?.name || parsed?.label || trimmed
          } catch {
            return trimmed
          }
        }
        return trimmed
      }
      return String(item)
    })
    .filter(Boolean)
    .join(", ")
}

export function AssignmentsPanel({ creatorId, initialData }: AssignmentsPanelProps) {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState("all")
  const [search, setSearch] = useState("")
  const [modalOpen, setModalOpen] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<AssignmentFormValues>({
    resolver: zodResolver(assignmentFormSchema),
    defaultValues: {
      creator_id: creatorId || "",
      product_id: "",
      variant_id: "",
      quantity: 1,
      notes: "",
    },
  })

  useEffect(() => {
    if (modalOpen) {
      reset({
        creator_id: creatorId || "",
        product_id: "",
        variant_id: "",
        quantity: 1,
        notes: "",
      })
    }
  }, [modalOpen, creatorId, reset])

  const selectedCreatorId = watch("creator_id")
  const selectedProductId = watch("product_id")
  const selectedVariantId = watch("variant_id")

  const isDefaultFilter = statusFilter === "all" && search === ""

  const { data, isLoading, error } = useQuery({
    queryKey: ["creator-assignments", creatorId, statusFilter, search],
    queryFn: () =>
      creatorService.getAssignments({ creatorId, status: statusFilter, search }),
    initialData: isDefaultFilter ? initialData : undefined,
  })

  const { data: creatorsRes } = useQuery({
    queryKey: ["creators-dropdown"],
    queryFn: () => creatorService.getCreators({ limit: 100 }),
    enabled: !creatorId && modalOpen,
  })

  const { data: productsRes } = useQuery({
    queryKey: ["products-for-assignment"],
    queryFn: async () => {
      const res = await fetch("/api/products?limit=100")
      if (!res.ok) throw new Error("Failed to fetch products")
      return res.json()
    },
    enabled: modalOpen,
  })

  const products = productsRes?.products || []
  const selectedProduct = products.find((p: any) => String(p.id) === selectedProductId)
  const variants = selectedProduct?.product_variants || []

  const createMutation = useMutation({
    mutationFn: (values: AssignmentFormValues) =>
      creatorService.createAssignment({
        creator_id: creatorId || values.creator_id,
        product_id: Number(values.product_id),
        variant_id: Number(values.variant_id),
        quantity: values.quantity,
        notes: values.notes,
      }),
    onSuccess: () => {
      toast.success("Product assigned to creator (inventory unchanged)")
      queryClient.invalidateQueries({ queryKey: ["creator-assignments"] })
      if (creatorId) queryClient.invalidateQueries({ queryKey: ["creator", creatorId] })
      queryClient.invalidateQueries({ queryKey: ["creator-overview"] })
      setModalOpen(false)
    },
    onError: (err: any) => toast.error(err?.message || "Failed to assign product"),
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      creatorService.updateAssignmentStatus(id, { status }),
    onSuccess: (_, { status }) => {
      toast.success(`Assignment marked as ${status}`)
      queryClient.invalidateQueries({ queryKey: ["creator-assignments"] })
      if (creatorId) queryClient.invalidateQueries({ queryKey: ["creator", creatorId] })
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update assignment"),
  })

  const assignments = data?.assignments || []

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product, SKU, creator..."
              className="pl-8 h-8 text-xs bg-white"
            />
          </div>
          <Combobox
            searchable={false}
            value={statusFilter}
            onValueChange={setStatusFilter}
            className="w-[140px] h-8"
            options={[
              { value: "all", label: "All Statuses" },
              { value: "assigned", label: "Assigned" },
              { value: "sent", label: "Sent" },
              { value: "received", label: "Received" },
              { value: "cancelled", label: "Cancelled" },
            ]}
          />
        </div>

        <Button
          size="sm"
          onClick={() => setModalOpen(true)}
          className="h-8 text-xs"
        >
          <Plus className="w-3.5 h-3.5 mr-1.5" />
          Assign Product
        </Button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {(error as Error).message}
        </div>
      )}

      {isLoading ? (
        <TableLoadingSkeleton rows={5} columns={6} />
      ) : assignments.length === 0 ? (
        <EmptyState
          title="No product assignments"
          description="Assign products to creators for manual dispatch tracking."
          actionLabel="Assign Product"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <Card className="bg-white border rounded-xl overflow-hidden shadow-2xs">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    {!creatorId && <TableHead className="text-xs font-semibold">Creator</TableHead>}
                    <TableHead className="text-xs font-semibold">Product & Variant</TableHead>
                    <TableHead className="text-xs font-semibold">SKU</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Qty</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                    <TableHead className="text-xs font-semibold">Timeline</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignments.map((a: any) => {
                    const img = parseImageUrl(a.product_variants?.image_url)
                    const colorText = formatColorNames(a.product_variants?.colors)
                    return (
                      <TableRow key={a.id} className="text-xs hover:bg-muted/30">
                        {!creatorId && (
                          <TableCell className="font-semibold">
                            {a.creators?.full_name || "—"}
                          </TableCell>
                        )}
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            {img ? (
                              <img
                                src={img}
                                alt={a.product?.name || "Product"}
                                className="w-9 h-9 rounded-md object-cover border shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-md bg-muted flex items-center justify-center border shrink-0">
                                <Package className="w-4 h-4 text-muted-foreground" />
                              </div>
                            )}
                            <div className="min-w-0 max-w-[200px]">
                              <p
                                className="font-semibold text-foreground truncate"
                                title={a.product?.name || `Product #${a.product_id}`}
                              >
                                {a.product?.name || `Product #${a.product_id}`}
                              </p>
                              <p className="text-[11px] text-muted-foreground truncate">
                                {colorText || `Variant #${a.variant_id}`}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-[11px]">
                          {a.product_variants?.sku || "—"}
                        </TableCell>
                        <TableCell className="text-right font-semibold">{a.quantity}</TableCell>
                        <TableCell>
                          <AssignmentStatusBadge status={a.status} />
                        </TableCell>
                        <TableCell className="text-[11px] text-muted-foreground space-y-0.5">
                          <div>Assigned: {a.assigned_at ? new Date(a.assigned_at).toLocaleDateString() : "—"}</div>
                          {a.sent_at && <div>Sent: {new Date(a.sent_at).toLocaleDateString()}</div>}
                          {a.received_at && <div>Received: {new Date(a.received_at).toLocaleDateString()}</div>}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {a.status === "assigned" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px] px-2"
                                onClick={() => statusMutation.mutate({ id: a.id, status: "sent" })}
                              >
                                <Truck className="w-3 h-3 mr-1" /> Mark Sent
                              </Button>
                            )}
                            {(a.status === "assigned" || a.status === "sent") && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-[11px] px-2"
                                  onClick={() => statusMutation.mutate({ id: a.id, status: "received" })}
                                >
                                  <CheckCircle2 className="w-3 h-3 mr-1" /> Received
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 text-[11px] px-2 text-red-600 hover:text-red-700"
                                  onClick={() => statusMutation.mutate({ id: a.id, status: "cancelled" })}
                                >
                                  <XCircle className="w-3 h-3" />
                                </Button>
                              </>
                            )}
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

      {/* Assign Product Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent
          onInteractOutside={(e) => e.preventDefault()}
          className="sm:max-w-md bg-white border rounded-xl overflow-hidden max-h-[90vh] overflow-y-auto"
        >
          <DialogHeader className="min-w-0">
            <DialogTitle className="text-base font-bold">Assign Product to Creator</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Inventory stock is not deducted automatically; Markline handles dispatch manually.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit((data) => createMutation.mutate(data))}
            className="space-y-3 py-2 min-w-0 w-full"
          >
            {!creatorId && (
              <div className="space-y-1.5 min-w-0">
                <Label className="text-xs font-semibold">Creator *</Label>
                <Combobox
                  value={selectedCreatorId}
                  onValueChange={(v) => setValue("creator_id", v, { shouldValidate: true })}
                  placeholder="Select creator..."
                  searchPlaceholder="Search creator by name or email..."
                  emptyText="No creators found."
                  options={(creatorsRes?.creators || []).map((c: any) => ({
                    value: c.id,
                    label: c.full_name,
                    subLabel: c.email || c.phone || undefined,
                  }))}
                />
                {errors.creator_id && (
                  <p className="text-[11px] text-red-600">{errors.creator_id.message}</p>
                )}
              </div>
            )}

            <div className="space-y-1.5 min-w-0">
              <Label className="text-xs font-semibold">Product *</Label>
              <Combobox
                value={selectedProductId}
                onValueChange={(v) => {
                  setValue("product_id", v, { shouldValidate: true })
                  setValue("variant_id", "", { shouldValidate: false })
                }}
                placeholder="Select product..."
                searchPlaceholder="Search product by name..."
                emptyText="No products found."
                options={products.map((p: any) => ({
                  value: String(p.id),
                  label: p.name,
                  subLabel: p.slug || undefined,
                }))}
              />
              {errors.product_id && (
                <p className="text-[11px] text-red-600">{errors.product_id.message}</p>
              )}
            </div>

            <div className="space-y-1.5 min-w-0">
              <Label className="text-xs font-semibold">Variant (Color) *</Label>
              <Combobox
                value={selectedVariantId}
                onValueChange={(v) => setValue("variant_id", v, { shouldValidate: true })}
                disabled={!selectedProductId}
                placeholder={selectedProductId ? "Select variant..." : "Select a product first"}
                searchPlaceholder="Search SKU or color..."
                emptyText="No variants found."
                options={variants.map((v: any) => {
                  const colorName = formatColorNames(v.colors)
                  return {
                    value: String(v.id),
                    label: `${colorName || `Variant #${v.id}`}${v.sku ? ` (${v.sku})` : ""}`,
                    subLabel: `Stock: ${v.stock ?? 0}`,
                    keywords: `${v.sku || ""} ${colorName}`,
                  }
                })}
              />
              {errors.variant_id && (
                <p className="text-[11px] text-red-600">{errors.variant_id.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Quantity *</Label>
              <Input
                type="number"
                min={1}
                {...register("quantity", { valueAsNumber: true })}
                className="w-full h-9 text-xs"
              />
              {errors.quantity && (
                <p className="text-[11px] text-red-600">{errors.quantity.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Internal Notes</Label>
              <Textarea
                {...register("notes")}
                placeholder="Dispatch instructions, size preference..."
                className="w-full text-xs min-h-[60px]"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModalOpen(false)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={createMutation.isPending}
                className="h-8 text-xs"
              >
                {createMutation.isPending ? "Saving..." : "Save Assignment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

