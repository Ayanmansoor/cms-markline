"use client"

import React, { useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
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
import { creatorStatusEnum } from "@/lib/validations/creator"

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
        })
      }
    }
  }, [open, creator, reset])

  const mutation = useMutation({
    mutationFn: async (values: CreatorFormValues) => {
      if (isEdit) {
        return creatorService.updateCreator(creator.id, values)
      }
      return creatorService.createCreator(values)
    },
    onSuccess: () => {
      toast.success(isEdit ? "Creator updated successfully" : "Creator added successfully")
      queryClient.invalidateQueries({ queryKey: ["creators"] })
      if (isEdit) {
        queryClient.invalidateQueries({ queryKey: ["creator", creator.id] })
      }
      queryClient.invalidateQueries({ queryKey: ["creator-overview"] })
      onOpenChange(false)
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save creator")
    },
  })

  const statusVal = watch("status")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onInteractOutside={(e) => e.preventDefault()}
        className="sm:max-w-lg bg-white border rounded-xl"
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
            <Button type="submit" size="sm" disabled={mutation.isPending} className="h-8 text-xs">
              {mutation.isPending ? "Saving..." : isEdit ? "Save Changes" : "Add Creator"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

