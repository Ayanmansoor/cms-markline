"use client"

import React, { useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Combobox } from "@/components/ui/combobox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { creatorService } from "@/services/creator.service"
import {
  STOREFRONT_BASE_URL,
  buildStorefrontProductBaseUrl,
  isValidMarklineDestinationUrl,
} from "@/lib/validations/creator"
import { AudienceCouponSelector } from "./audience-coupon-selector"

const editReferralLinkFormSchema = z
  .object({
    assignment_id: z.string().min(1, "Product assignment is required"),
    destination_url: z
      .string()
      .trim()
      .refine(isValidMarklineDestinationUrl, {
        message: "Destination URL must belong to shopmarkline.in or be a relative path",
      })
      .optional()
      .or(z.literal("")),
    commission_type: z.enum(["percentage", "fixed"]),
    commission_value: z.number().min(0, "Commission cannot be negative"),
    attribution_days: z.number().int().min(1, "Minimum 1 day").max(365, "Maximum 365 days"),
    is_active: z.boolean(),
    audience_coupon_id: z.string().uuid().optional().nullable(),
  })
  .refine(
    (data) => !(data.commission_type === "percentage" && data.commission_value > 100),
    {
      message: "Percentage commission cannot exceed 100%",
      path: ["commission_value"],
    }
  )

type EditReferralLinkFormValues = z.infer<typeof editReferralLinkFormSchema>

interface EditReferralLinkDialogProps {
  link: any | null
  onClose: () => void
  creatorId?: string
}

export function EditReferralLinkDialog({
  link,
  onClose,
  creatorId,
}: EditReferralLinkDialogProps) {
  const queryClient = useQueryClient()
  const open = Boolean(link?.id)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<EditReferralLinkFormValues>({
    resolver: zodResolver(editReferralLinkFormSchema),
    defaultValues: {
      assignment_id: "",
      destination_url: STOREFRONT_BASE_URL,
      commission_type: "percentage",
      commission_value: 10,
      attribution_days: 30,
      is_active: true,
      audience_coupon_id: null,
    },
  })

  useEffect(() => {
    if (link) {
      reset({
        assignment_id: link.assignment_id || "",
        destination_url: link.destination_url || STOREFRONT_BASE_URL,
        commission_type: link.commission_type === "fixed" ? "fixed" : "percentage",
        commission_value: Number(link.commission_value ?? 0),
        attribution_days: Number(link.attribution_days ?? 30),
        is_active: link.is_active !== false,
        audience_coupon_id: link.audience_coupon_id || null,
      })
    }
  }, [link, reset])

  const selectedAssignmentId = watch("assignment_id")
  const commissionType = watch("commission_type")
  const isActive = watch("is_active")
  const audienceCouponId = watch("audience_coupon_id")

  const { data: assignmentsFilterRes } = useQuery({
    queryKey: ["creator-assignments-filter", creatorId, link?.id],
    queryFn: () =>
      creatorService.getAssignmentsFilter({
        creatorId,
        includeLinkId: link?.id,
      }),
    enabled: open,
  })

  const availableAssignments = (assignmentsFilterRes?.assignments || []).filter(
    (a: any) => a.is_available
  )

  useEffect(() => {
    if (!link || !selectedAssignmentId) return
    if (selectedAssignmentId === link.assignment_id && link.destination_url?.includes("rt=")) {
      setValue("destination_url", link.destination_url)
      return
    }
    const chosen = availableAssignments.find((a: any) => a.id === selectedAssignmentId)
    if (!chosen) return
    const basePath = buildStorefrontProductBaseUrl(chosen.product_slug)
    setValue("destination_url", `${basePath}?rt=<encrypted-on-save>`)
  }, [selectedAssignmentId, link, availableAssignments, setValue])

  const updateMutation = useMutation({
    mutationFn: (values: EditReferralLinkFormValues) =>
      creatorService.updateReferralLink(link.id, {
        assignment_id: values.assignment_id,
        destination_url: (values.destination_url || "").trim(),
        commission_type: values.commission_type,
        commission_value: values.commission_value,
        attribution_days: values.attribution_days,
        is_active: values.is_active,
        audience_coupon_id: values.audience_coupon_id || null,
      }),
    onSuccess: () => {
      toast.success("Referral link updated")
      queryClient.invalidateQueries({ queryKey: ["creator-referral-links"] })
      queryClient.invalidateQueries({ queryKey: ["creator-assignments-filter"] })
      if (creatorId) queryClient.invalidateQueries({ queryKey: ["creator", creatorId] })
      queryClient.invalidateQueries({ queryKey: ["creator-overview"] })
      onClose()
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update referral link"),
  })

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        onInteractOutside={(e) => e.preventDefault()}
        className="sm:max-w-md bg-white border rounded-xl overflow-hidden max-h-[90vh] overflow-y-auto"
      >
        <DialogHeader className="min-w-0">
          <DialogTitle className="text-base font-bold">
            Edit Referral Link ({link?.referral_code})
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Existing snapshotted commissions will not change when you update link settings.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit((data) => updateMutation.mutate(data))}
          className="space-y-3 py-2 min-w-0 w-full"
        >
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Product Assignment *</Label>
            <Combobox
              value={selectedAssignmentId}
              onValueChange={(v) => setValue("assignment_id", v, { shouldValidate: true })}
              placeholder="Select product assignment..."
              searchPlaceholder="Search by creator, product, or SKU..."
              emptyText="No available assignments found."
              options={availableAssignments.map((a: any) => ({
                value: a.id,
                label: `${a.product_name} (${a.variant_sku})`,
                subLabel: `${a.creator_name} • Qty: ${a.quantity} • ${a.status}`,
                keywords: `${a.creator_name} ${a.product_name} ${a.variant_sku}`,
              }))}
            />
            {errors.assignment_id && (
              <p className="text-[11px] text-red-600">{errors.assignment_id.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Generated Referral URL</Label>
            <Input
              {...register("destination_url")}
              readOnly
              disabled
              placeholder="Select an assignment to auto-generate URL..."
              className="w-full h-9 text-xs bg-slate-50 text-slate-600 cursor-not-allowed"
            />
            {errors.destination_url && (
              <p className="text-[11px] text-red-600">{errors.destination_url.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Commission Type</Label>
              <Combobox
                searchable={false}
                value={commissionType}
                onValueChange={(v) =>
                  setValue("commission_type", v as "percentage" | "fixed", { shouldValidate: true })
                }
                options={[
                  { value: "percentage", label: "Percentage (%)" },
                  { value: "fixed", label: "Fixed Amount (₹)" },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                {commissionType === "percentage" ? "Rate (%)" : "Amount (₹)"}
              </Label>
              <Input
                type="number"
                min={0}
                max={commissionType === "percentage" ? 100 : undefined}
                step="0.01"
                {...register("commission_value", { valueAsNumber: true })}
                className="w-full h-9 text-xs"
              />
              {errors.commission_value && (
                <p className="text-[11px] text-red-600">{errors.commission_value.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-center">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Attribution Window (Days)</Label>
              <Input
                type="number"
                min={1}
                max={365}
                {...register("attribution_days", { valueAsNumber: true })}
                className="w-full h-9 text-xs"
              />
              {errors.attribution_days && (
                <p className="text-[11px] text-red-600">{errors.attribution_days.message}</p>
              )}
            </div>

            <div className="flex items-center justify-between pt-5">
              <Label className="text-xs font-semibold">Active</Label>
              <Switch checked={isActive} onCheckedChange={(v) => setValue("is_active", v)} />
            </div>
          </div>

          <AudienceCouponSelector
            value={audienceCouponId}
            onChange={(id) => setValue("audience_coupon_id", id, { shouldValidate: true })}
            initialCoupon={link?.audience_coupon}
          />

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="h-8 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={updateMutation.isPending}
              className="h-8 text-xs"
            >
              {updateMutation.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
