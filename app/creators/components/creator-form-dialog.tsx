"use client"

import React, { useEffect, useRef } from "react"
import { useForm, type UseFormRegisterReturn } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Combobox } from "@/components/ui/combobox"
import { creatorService } from "@/services/creator.service"
import { buildPayoutDetailsSchema, creatorStatusEnum } from "@/lib/validations/creator"
import type { PayoutDetailsView } from "@/lib/creator/payout-details"

// Payout details are saved by a second call (PUT /api/creators/[id]/payout-details).
// The account number and PAN are never loaded into the form: empty fields keep the saved values.
const payoutFormSchema = z
  .object({
    payout_method: z.enum(["", "bank", "upi"]),
    account_holder_name: z.string(),
    bank_name: z.string(),
    account_number: z.string(),
    confirm_account_number: z.string(),
    ifsc_code: z.string(),
    upi_id: z.string(),
    pan_number: z.string(),
    clear_pan: z.boolean(),
    /** A bank account number is already saved, so it may be left empty. */
    has_saved_account: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (!v.payout_method) return
    const result = buildPayoutDetailsSchema({
      requireAccountNumber: !v.has_saved_account,
      requireConfirmation: true,
    }).safeParse({ ...v, payout_method: v.payout_method })
    if (result.success) return
    for (const issue of result.error.issues) {
      ctx.addIssue({ code: "custom", message: issue.message, path: issue.path })
    }
  })

type PayoutFormValues = z.infer<typeof payoutFormSchema>

const emptyPayout: PayoutFormValues = {
  payout_method: "",
  account_holder_name: "",
  bank_name: "",
  account_number: "",
  confirm_account_number: "",
  ifsc_code: "",
  upi_id: "",
  pan_number: "",
  clear_pan: false,
  has_saved_account: false,
}

function payoutFormValues(details: PayoutDetailsView | null): PayoutFormValues {
  if (!details) return emptyPayout
  return {
    ...emptyPayout,
    payout_method: details.payout_method,
    account_holder_name: details.account_holder_name || "",
    bank_name: details.bank_name || "",
    ifsc_code: details.ifsc_code || "",
    upi_id: details.upi_id || "",
    has_saved_account: details.payout_method === "bank" && details.has_account_number,
  }
}

/** Upper-cases the input as it is typed, keeping the caret where it was. */
function upperCaseOnChange(field: UseFormRegisterReturn) {
  return (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.target
    const { selectionStart, selectionEnd } = el
    el.value = el.value.toUpperCase()
    el.setSelectionRange(selectionStart, selectionEnd)
    return field.onChange(e)
  }
}

class PayoutSaveError extends Error {}

const creatorFormSchema = z.object({
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  email: z.string().trim().email("Invalid email address").optional().or(z.literal("")),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[0-9\s-]{8,15}$/, "Invalid phone number format")
    .optional()
    .or(z.literal("")),
  instagram_url: z.string().trim().url("Invalid Instagram URL").optional().or(z.literal("")),
  youtube_url: z.string().trim().url("Invalid YouTube URL").optional().or(z.literal("")),
  profile_image: z.string().trim().url("Invalid profile image URL").optional().or(z.literal("")),
  status: creatorStatusEnum,
  admin_notes: z.string().trim().max(2000).optional().or(z.literal("")),
  payout: payoutFormSchema,
})

type CreatorFormValues = z.infer<typeof creatorFormSchema>

interface CreatorFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  creator?: any | null
}

export function CreatorFormDialog({ open, onOpenChange, creator }: CreatorFormDialogProps) {
  const queryClient = useQueryClient()
  const isEdit = Boolean(creator?.id)
  // Set when a new creator was saved but its payout details were not: a retry updates it.
  const createdIdRef = useRef<string | null>(null)
  const payoutAppliedRef = useRef(false)

  const payoutQuery = useQuery({
    queryKey: ["creator-payout", creator?.id],
    queryFn: () => creatorService.getPayoutDetails(creator.id),
    enabled: open && isEdit,
    refetchOnWindowFocus: false,
  })
  const savedPayout = isEdit ? payoutQuery.data?.details ?? null : null
  const payoutLoading = isEdit && payoutQuery.isLoading

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CreatorFormValues>({
    resolver: zodResolver(creatorFormSchema),
    defaultValues: {
      full_name: "",
      email: "",
      phone: "",
      instagram_url: "",
      youtube_url: "",
      profile_image: "",
      status: "approved",
      admin_notes: "",
      payout: emptyPayout,
    },
  })

  useEffect(() => {
    if (open) {
      if (creator) {
        const validStatuses = ["pending", "approved", "rejected", "suspended"]
        const normalized = validStatuses.includes(creator.status) ? creator.status : "approved"
        reset({
          full_name: creator.full_name || "",
          email: creator.email || "",
          phone: creator.phone || "",
          instagram_url: creator.instagram_url || "",
          youtube_url: creator.youtube_url || "",
          profile_image: creator.profile_image || "",
          status: normalized as CreatorFormValues["status"],
          admin_notes: creator.admin_notes || "",
          payout: emptyPayout,
        })
      } else {
        reset({
          full_name: "",
          email: "",
          phone: "",
          instagram_url: "",
          youtube_url: "",
          profile_image: "",
          status: "approved",
          admin_notes: "",
          payout: emptyPayout,
        })
      }
      createdIdRef.current = null
      payoutAppliedRef.current = false
    }
  }, [open, creator, reset])

  // Saved payout details arrive after the dialog opens; apply them once per opening.
  useEffect(() => {
    if (!open || !isEdit || payoutAppliedRef.current || payoutQuery.data === undefined) return
    payoutAppliedRef.current = true
    setValue("payout", payoutFormValues(payoutQuery.data.details ?? null))
  }, [open, isEdit, payoutQuery.data, setValue])

  const mutation = useMutation({
    mutationFn: async ({ payout, ...values }: CreatorFormValues) => {
      let creatorId: string | null = isEdit ? creator.id : createdIdRef.current
      if (creatorId) {
        await creatorService.updateCreator(creatorId, values)
      } else {
        const res = await creatorService.createCreator(values)
        creatorId = res?.creator?.id as string
        createdIdRef.current = creatorId
      }

      if (payout.payout_method) {
        // Empty account number / PAN keep the saved values (the API merges them).
        const fields: Record<string, unknown> = { ...payout }
        delete fields.has_saved_account
        try {
          await creatorService.savePayoutDetails(creatorId, fields)
        } catch (err) {
          throw new PayoutSaveError((err as Error)?.message || "Failed to save payout details")
        }
      }
      return creatorId
    },
    onSuccess: (creatorId) => {
      queryClient.invalidateQueries({ queryKey: ["creator-payout", creatorId] })
      toast.success(isEdit ? "Creator updated successfully" : "Creator added successfully")
      queryClient.invalidateQueries({ queryKey: ["creators"] })
      if (isEdit) {
        queryClient.invalidateQueries({ queryKey: ["creator", creator.id] })
      }
      queryClient.invalidateQueries({ queryKey: ["creator-overview"] })
      onOpenChange(false)
    },
    onError: (err: any) => {
      if (err instanceof PayoutSaveError) {
        // The creator itself is saved: refresh lists, keep the dialog open to fix the payout fields.
        queryClient.invalidateQueries({ queryKey: ["creators"] })
        queryClient.invalidateQueries({ queryKey: ["creator-overview"] })
        if (isEdit) queryClient.invalidateQueries({ queryKey: ["creator", creator.id] })
        toast.error(`Creator saved, but payout details were not: ${err.message}`)
        return
      }
      toast.error(err?.message || "Failed to save creator")
    },
  })

  // A payout error from an earlier opening should not show again.
  const { reset: resetMutation } = mutation
  useEffect(() => {
    if (open) resetMutation()
  }, [open, resetMutation])

  const statusVal = watch("status")
  const payoutMethod = watch("payout.payout_method")
  const clearPan = watch("payout.clear_pan")
  const payoutErrors = errors.payout
  const payoutError = mutation.error instanceof PayoutSaveError ? mutation.error.message : null
  const ifscField = register("payout.ifsc_code")
  const panField = register("payout.pan_number")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onInteractOutside={(e) => e.preventDefault()}
        className="sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white border rounded-xl"
      >
        <DialogHeader>
          <DialogTitle className="text-base font-bold">
            {isEdit ? "Edit Creator" : "Add New Creator"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {isEdit
              ? "Update creator profile details and operational status."
              : "Onboard a creator to assign products, generate referral links, and track commissions."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit((data) => mutation.mutate(data))} className="space-y-4 py-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label className="text-xs font-semibold">Full Name *</Label>
              <Input
                {...register("full_name")}
                placeholder="e.g. Rahul Sharma"
                className="w-full h-9 text-xs"
              />
              {errors.full_name && (
                <p className="text-[11px] text-red-600">{errors.full_name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Email</Label>
              <Input
                type="email"
                {...register("email")}
                placeholder="creator@example.com"
                className="w-full h-9 text-xs"
              />
              {errors.email && <p className="text-[11px] text-red-600">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Phone</Label>
              <Input
                {...register("phone")}
                placeholder="+91 9876543210"
                className="w-full h-9 text-xs"
              />
              {errors.phone && <p className="text-[11px] text-red-600">{errors.phone.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Instagram URL</Label>
              <Input
                {...register("instagram_url")}
                placeholder="https://instagram.com/username"
                className="w-full h-9 text-xs"
              />
              {errors.instagram_url && (
                <p className="text-[11px] text-red-600">{errors.instagram_url.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">YouTube URL</Label>
              <Input
                {...register("youtube_url")}
                placeholder="https://youtube.com/@channel"
                className="w-full h-9 text-xs"
              />
              {errors.youtube_url && (
                <p className="text-[11px] text-red-600">{errors.youtube_url.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Profile Image URL</Label>
              <Input
                {...register("profile_image")}
                placeholder="https://..."
                className="w-full h-9 text-xs"
              />
              {errors.profile_image && (
                <p className="text-[11px] text-red-600">{errors.profile_image.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Status</Label>
              <Combobox
                searchable={false}
                value={statusVal}
                onValueChange={(v) => setValue("status", v as CreatorFormValues["status"])}
                options={[
                  { value: "approved", label: "Approved" },
                  { value: "pending", label: "Pending" },
                  { value: "suspended", label: "Suspended" },
                  { value: "rejected", label: "Rejected" },
                ]}
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <Label className="text-xs font-semibold">Admin Notes</Label>
              <Textarea
                {...register("admin_notes")}
                placeholder="Internal notes about collaboration, niche, or payout preferences..."
                className="text-xs min-h-[70px]"
              />
            </div>
          </div>

          <section aria-labelledby="payout-details-heading" className="border-t pt-4 space-y-3">
            <div>
              <h3 id="payout-details-heading" className="text-sm font-semibold">
                Payout details
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Where commission is paid. Visible to CMS admins only.
              </p>
            </div>

            {payoutLoading ? (
              <p className="text-xs text-muted-foreground">Loading saved payout details...</p>
            ) : (
              <>
                {isEdit && payoutQuery.isError && (
                  <p className="text-[11px] text-red-600">
                    Could not load saved payout details. Saving the creator still works.
                  </p>
                )}

                <div role="radiogroup" aria-label="Payout method" className="flex flex-wrap gap-2">
                  {[
                    ...(savedPayout ? [] : [{ value: "", label: "Not now" }]),
                    { value: "bank", label: "Bank transfer" },
                    { value: "upi", label: "UPI" },
                  ].map((opt) => (
                    <label
                      key={opt.value || "none"}
                      className="flex items-center gap-2 rounded-lg border px-3 h-8 text-xs cursor-pointer has-[:checked]:border-foreground has-[:checked]:bg-muted"
                    >
                      <input
                        type="radio"
                        value={opt.value}
                        {...register("payout.payout_method")}
                        className="accent-foreground"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>

                {payoutMethod === "bank" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2 space-y-1.5">
                      <Label htmlFor="payout-holder" className="text-xs font-semibold">
                        Account Holder Name *
                      </Label>
                      <Input
                        id="payout-holder"
                        {...register("payout.account_holder_name")}
                        placeholder="As printed on the bank account"
                        autoComplete="off"
                        aria-invalid={Boolean(payoutErrors?.account_holder_name)}
                        className="w-full h-9 text-xs"
                      />
                      {payoutErrors?.account_holder_name && (
                        <p className="text-[11px] text-red-600">
                          {payoutErrors.account_holder_name.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="payout-bank" className="text-xs font-semibold">
                        Bank Name *
                      </Label>
                      <Input
                        id="payout-bank"
                        {...register("payout.bank_name")}
                        placeholder="e.g. HDFC Bank"
                        autoComplete="off"
                        aria-invalid={Boolean(payoutErrors?.bank_name)}
                        className="w-full h-9 text-xs"
                      />
                      {payoutErrors?.bank_name && (
                        <p className="text-[11px] text-red-600">{payoutErrors.bank_name.message}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="payout-ifsc" className="text-xs font-semibold">
                        IFSC *
                      </Label>
                      <Input
                        id="payout-ifsc"
                        {...ifscField}
                        onChange={upperCaseOnChange(ifscField)}
                        placeholder="HDFC0001234"
                        maxLength={11}
                        autoComplete="off"
                        spellCheck={false}
                        aria-invalid={Boolean(payoutErrors?.ifsc_code)}
                        className="w-full h-9 text-xs uppercase"
                      />
                      {payoutErrors?.ifsc_code && (
                        <p className="text-[11px] text-red-600">{payoutErrors.ifsc_code.message}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="payout-account" className="text-xs font-semibold">
                        Account Number {savedPayout?.has_account_number ? "" : "*"}
                      </Label>
                      <Input
                        id="payout-account"
                        {...register("payout.account_number")}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder={savedPayout?.account_number || "9-18 digits"}
                        aria-invalid={Boolean(payoutErrors?.account_number)}
                        className="w-full h-9 text-xs"
                      />
                      {payoutErrors?.account_number && (
                        <p className="text-[11px] text-red-600">
                          {payoutErrors.account_number.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="payout-account-confirm" className="text-xs font-semibold">
                        Confirm Account Number
                      </Label>
                      <Input
                        id="payout-account-confirm"
                        {...register("payout.confirm_account_number")}
                        inputMode="numeric"
                        autoComplete="off"
                        onPaste={(e) => e.preventDefault()}
                        placeholder="Type it again"
                        aria-invalid={Boolean(payoutErrors?.confirm_account_number)}
                        className="w-full h-9 text-xs"
                      />
                      {payoutErrors?.confirm_account_number && (
                        <p className="text-[11px] text-red-600">
                          {payoutErrors.confirm_account_number.message}
                        </p>
                      )}
                    </div>

                    {savedPayout?.payout_method === "bank" && savedPayout.has_account_number && (
                      <p className="sm:col-span-2 text-[11px] text-muted-foreground">
                        Saved account {savedPayout.account_number}. Leave empty to keep the saved
                        account number.
                      </p>
                    )}
                  </div>
                )}

                {payoutMethod === "upi" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="payout-upi" className="text-xs font-semibold">
                      UPI ID *
                    </Label>
                    <Input
                      id="payout-upi"
                      {...register("payout.upi_id")}
                      placeholder="name@okhdfcbank"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-invalid={Boolean(payoutErrors?.upi_id)}
                      className="w-full h-9 text-xs"
                    />
                    {payoutErrors?.upi_id && (
                      <p className="text-[11px] text-red-600">{payoutErrors.upi_id.message}</p>
                    )}
                    {savedPayout?.payout_method === "bank" && (
                      <p className="text-[11px] text-muted-foreground">
                        Saving with UPI removes the saved bank account.
                      </p>
                    )}
                  </div>
                )}

                {payoutMethod && (
                  <div className="space-y-1.5">
                    <Label htmlFor="payout-pan" className="text-xs font-semibold">
                      PAN (optional)
                    </Label>
                    <Input
                      id="payout-pan"
                      {...panField}
                      onChange={upperCaseOnChange(panField)}
                      placeholder={savedPayout?.pan_number || "ABCDE1234F"}
                      maxLength={10}
                      autoComplete="off"
                      spellCheck={false}
                      readOnly={clearPan}
                      aria-invalid={Boolean(payoutErrors?.pan_number)}
                      className="w-full h-9 text-xs uppercase"
                    />
                    {payoutErrors?.pan_number && (
                      <p className="text-[11px] text-red-600">{payoutErrors.pan_number.message}</p>
                    )}
                    {savedPayout?.has_pan && (
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                        <span>
                          Saved PAN {savedPayout.pan_number}. Leave empty to keep it.
                        </span>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            {...register("payout.clear_pan")}
                            className="accent-foreground"
                          />
                          Remove saved PAN
                        </label>
                      </div>
                    )}
                  </div>
                )}

                {payoutError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-[11px] text-red-700"
                  >
                    The creator was saved, but the payout details were not: {payoutError}. Fix the
                    details and save again.
                  </div>
                )}
              </>
            )}
          </section>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={mutation.isPending || payoutLoading}
              className="h-8 text-xs"
            >
              {mutation.isPending ? "Saving..." : isEdit ? "Save Changes" : "Add Creator"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

