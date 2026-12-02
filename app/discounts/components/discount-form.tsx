"use client"

import React, { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import {
  CheckCircle2Icon,
  CircleDollarSignIcon,
  ClockIcon,
  CreditCardIcon,
  PercentIcon,
  SparklesIcon,
  TagIcon,
  UsersIcon,
} from "lucide-react"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import {
  DISCOUNT_CATEGORY_LABELS,
  formatProductCardDiscountLabel,
  type DiscountCategory,
} from "@/lib/validations/discount"

interface DiscountFormValues {
  name: string
  discountCategory: DiscountCategory
  code: string
  description: string
  discountType: "PERCENTAGE" | "FIXED_AMOUNT"
  discountValue: string
  minPurchase: string
  minQuantity: string
  isMinimumRequirement: boolean
  isRestricted: boolean
  selectedUserId: string
  startDate: string
  endDate: string
  noEndDate: boolean
  limitTotal: boolean
  maxUses: string
  limitPerCustomer: boolean
  isActive: boolean
  showOnProductCard: boolean
}

const getNowString = () => {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

const defaultFormValues: DiscountFormValues = {
  name: "",
  discountCategory: "COUPON",
  code: "",
  description: "",
  discountType: "PERCENTAGE",
  discountValue: "20",
  minPurchase: "0",
  minQuantity: "1",
  isMinimumRequirement: false,
  isRestricted: false,
  selectedUserId: "",
  startDate: getNowString(),
  endDate: "",
  noEndDate: true,
  limitTotal: true,
  maxUses: "1000",
  limitPerCustomer: true,
  isActive: true,
  showOnProductCard: false,
}

interface DiscountFormProps {
  mode: "create" | "edit"
  discountId?: string
}

export function DiscountForm({ mode, discountId }: DiscountFormProps) {
  const router = useRouter()
  const queryClient = useQueryClient()

  const { register, watch, setValue, reset, getValues, control } = useForm<DiscountFormValues>({
    defaultValues: defaultFormValues,
  })

  const discountCategory = watch("discountCategory")
  const discountType = watch("discountType")
  const discountValue = watch("discountValue")
  const isMinimumRequirement = watch("isMinimumRequirement")
  const minPurchase = watch("minPurchase")
  const isRestricted = watch("isRestricted")
  const selectedUserId = watch("selectedUserId")
  const startDate = watch("startDate")
  const endDate = watch("endDate")
  const noEndDate = watch("noEndDate")
  const limitTotal = watch("limitTotal")
  const maxUses = watch("maxUses")
  const isActive = watch("isActive")
  const showOnProductCard = watch("showOnProductCard")

  const isOnlinePayment = discountCategory === "ONLINE_PAYMENT"

  const { data: customersData } = useQuery({
    queryKey: ["customers-list-raw"],
    queryFn: async () => {
      const res = await fetch("/api/customers?limit=100")
      if (!res.ok) throw new Error("Failed to fetch customers")
      return res.json()
    },
  })
  const customersList = customersData?.customers || []

  const { data: discountResponse, isLoading: isDiscountLoading } = useQuery({
    queryKey: ["discount", discountId],
    queryFn: async () => {
      const res = await fetch(`/api/discounts/${discountId}`)
      if (!res.ok) throw new Error("Failed to fetch discount details")
      return res.json()
    },
    enabled: mode === "edit" && Boolean(discountId),
  })

  useEffect(() => {
    if (mode === "edit" && discountResponse?.success && discountResponse.discount) {
      const d = discountResponse.discount
      reset({
        name: d.name || "",
        discountCategory: (d.discount_type || "COUPON") as DiscountCategory,
        code: d.code || "",
        description: d.description || "",
        discountType: d.inPercent ? "PERCENTAGE" : "FIXED_AMOUNT",
        discountValue: String(d.discount_persent ?? "0"),
        isMinimumRequirement: !!d.isMinimumRequirement,
        minPurchase: d.purchase_amount !== null && d.purchase_amount !== undefined ? String(d.purchase_amount) : "0",
        minQuantity: d.quantity !== null && d.quantity !== undefined ? String(d.quantity) : "1",
        isRestricted: Boolean(d.user),
        selectedUserId: d.user || "",
        startDate: d.discount_start ? `${d.discount_start}T00:00` : getNowString(),
        endDate: d.discount_end ? `${d.discount_end}T00:00` : "",
        noEndDate: !d.discount_end,
        limitTotal: Boolean(d.usage && d.usage > 0),
        maxUses: d.usage && d.usage > 0 ? String(d.usage) : "",
        limitPerCustomer: !!d.limit_per_customer,
        isActive: d.is_active !== false,
        showOnProductCard: Boolean(d.show_on_product_card),
      })
    }
  }, [mode, discountResponse, reset])

  const parsedVal = parseFloat(discountValue) || 0
  const subtotal = 240.0
  const discountApplied =
    discountType === "PERCENTAGE" ? (subtotal * parsedVal) / 100 : parsedVal
  const total = Math.max(0, subtotal - discountApplied)
  const productCardPreview = formatProductCardDiscountLabel(
    parsedVal,
    discountType === "PERCENTAGE"
  )

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "Ongoing"
    try {
      return new Date(dateStr).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    } catch {
      return "Ongoing"
    }
  }

  const saveMutation = useMutation({
    mutationFn: async (payload: any) => {
      const endpoint = mode === "edit" ? `/api/discounts/${discountId}` : "/api/discounts"
      const method = mode === "edit" ? "PUT" : "POST"
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to save discount")
      return data
    },
    onSuccess: () => {
      toast.success(
        mode === "edit" ? "Discount updated successfully!" : "Discount created successfully!"
      )
      queryClient.invalidateQueries({ queryKey: ["discounts"] })
      if (discountId) queryClient.invalidateQueries({ queryKey: ["discount", discountId] })
      router.push("/discounts")
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to save discount")
    },
  })

  const handleSave = () => {
    const v = getValues()
    if (!v.name.trim()) {
      toast.error("Discount name is required!")
      return
    }
    const val = parseFloat(v.discountValue)
    if (isNaN(val) || val <= 0) {
      toast.error("Discount value must be greater than zero!")
      return
    }
    if (v.discountType === "PERCENTAGE" && val > 100) {
      toast.error("Percentage discount cannot exceed 100%!")
      return
    }

    const startPart = v.startDate
      ? v.startDate.split("T")[0]
      : new Date().toISOString().split("T")[0]
    const endPart = v.noEndDate || !v.endDate ? null : v.endDate.split("T")[0]

    if (endPart && new Date(startPart) > new Date(endPart)) {
      toast.error("Start date cannot be after end date!")
      return
    }

    const payload = {
      name: v.name.trim(),
      discount_type: v.discountCategory,
      code: v.discountCategory === "ONLINE_PAYMENT" ? null : v.code.trim() || null,
      inPercent: v.discountType === "PERCENTAGE",
      discount_persent: val,
      discount_start: startPart,
      discount_end: endPart,
      is_active: v.isActive,
      show_on_product_card: v.showOnProductCard,
      payment_method: v.discountCategory === "ONLINE_PAYMENT" ? "ONLINE" : null,
      isMinimumRequirement: v.isMinimumRequirement,
      purchase_amount: v.isMinimumRequirement ? parseFloat(v.minPurchase) || 0 : null,
      quantity: v.isMinimumRequirement ? parseInt(v.minQuantity, 10) || 0 : null,
      user: v.isRestricted && v.selectedUserId ? v.selectedUserId : null,
      limit_per_customer: v.limitPerCustomer,
    }

    saveMutation.mutate(payload)
  }

  const isPending = (mode === "edit" && isDiscountLoading) || saveMutation.isPending
  const pageTitle = mode === "edit" ? "Edit Discount" : "Create Discount"

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-white flex flex-col h-screen overflow-hidden">
        <SiteHeader />

        <div className="flex-1 overflow-y-auto p-8">
          <div className="flex items-center justify-between mb-8 w-full">
            <div>
              <div className="flex items-center text-xs text-slate-500 mb-1">
                <span
                  className="hover:text-slate-900 cursor-pointer"
                  onClick={() => router.push("/discounts")}
                >
                  Discounts
                </span>
                <span className="mx-1">{">"}</span>
                <span className="font-bold text-slate-900">{pageTitle}</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[#0f172a]">{pageTitle}</h1>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => router.push("/discounts")}
                disabled={isPending}
                className="px-4 py-2 text-sm font-bold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isPending}
                className="px-4 py-2 text-sm font-bold text-white bg-slate-900 rounded-md hover:bg-black transition-colors disabled:opacity-50 cursor-pointer"
              >
                {saveMutation.isPending ? "Saving..." : "Save Discount"}
              </button>
            </div>
          </div>

          {mode === "edit" && isDiscountLoading ? (
            <div className="text-sm font-medium text-slate-500 py-8 text-center bg-white border border-slate-200 rounded-xl shadow-sm w-full">
              Loading discount details...
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 w-full">
              {/* Left Column - Form Sections */}
              <div className="space-y-6">
                {/* Discount Type Selection */}
                <Card className="shadow-sm border border-slate-200 rounded-xl bg-white overflow-hidden">
                  <CardHeader className="bg-white border-b border-slate-100 pt-3 pb-3 px-6 flex flex-row items-center justify-between">
                    <CardTitle className="text-sm font-bold text-slate-900">
                      Discount Type
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      <Label htmlFor="discount-active" className="text-xs font-bold text-slate-700">
                        Active
                      </Label>
                      <Controller
                        name="isActive"
                        control={control}
                        render={({ field }) => (
                          <Switch
                            id="discount-active"
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            className="data-[state=checked]:bg-slate-900 data-[state=unchecked]:bg-slate-200"
                          />
                        )}
                      />
                    </div>
                  </CardHeader>
                  <CardContent className="p-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {(
                        [
                          {
                            value: "COUPON",
                            label: "Coupon Discount",
                            desc: "Code entered at checkout",
                          },
                          {
                            value: "ONLINE_PAYMENT",
                            label: "Online Payment Discount",
                            desc: "Auto-applied on online pay",
                          },
                          {
                            value: "PROMOTIONAL",
                            label: "Promotional Discount",
                            desc: "Storefront campaign offer",
                          },
                        ] as const
                      ).map((opt) => {
                        const selected = discountCategory === opt.value
                        return (
                          <div
                            key={opt.value}
                            onClick={() => setValue("discountCategory", opt.value)}
                            className={`p-3.5 border-2 rounded-lg cursor-pointer transition-all ${
                              selected
                                ? "border-slate-900 bg-slate-50"
                                : "border-slate-200 hover:border-slate-300"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <div
                                className={`w-4 h-4 rounded-full border bg-white shrink-0 ${
                                  selected ? "border-slate-900 border-4" : "border-slate-300"
                                }`}
                              />
                              <span className="text-xs font-bold text-slate-900">{opt.label}</span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-1.5 pl-6">{opt.desc}</p>
                          </div>
                        )
                      })}
                    </div>
                  </CardContent>
                </Card>

                {/* General Information */}
                <Card className="shadow-sm border border-slate-200 rounded-xl bg-white overflow-hidden">
                  <CardHeader className="bg-white border-b border-slate-100 pt-3 pb-3 px-6">
                    <CardTitle className="text-sm font-bold text-slate-900">
                      General Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-6 space-y-5">
                    <div className="space-y-2">
                      <Label className="text-xs font-bold text-slate-700">Discount Name</Label>
                      <Input
                        {...register("name")}
                        className="h-10 text-sm font-semibold border-slate-200 !text-black placeholder:text-slate-400"
                        placeholder={
                          isOnlinePayment
                            ? "e.g. Online Payment Offer"
                            : "e.g. Seasonal Spring Discount"
                        }
                      />
                    </div>
                    {!isOnlinePayment ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <div className="space-y-2">
                          <Label className="text-xs font-bold text-slate-700">Internal Code</Label>
                          <Input
                            {...register("code")}
                            className="h-10 text-sm font-semibold border-slate-200 !text-black placeholder:text-slate-400"
                            placeholder="e.g. SPRING20"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-xs font-bold text-slate-700">
                            Description (Internal)
                          </Label>
                          <Input
                            {...register("description")}
                            className="h-10 text-sm font-semibold border-slate-200 !text-black placeholder:text-slate-400"
                            placeholder="Short context of campaign"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-blue-200 bg-blue-50/60 px-4 py-3 text-xs text-blue-800 font-medium">
                        No coupon code required. This discount is automatically applied when the
                        customer selects online payment at checkout.
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Value */}
                <Card className="shadow-sm border border-slate-200 rounded-xl bg-white overflow-hidden">
                  <CardHeader className="bg-white border-b border-slate-100 pt-3 pb-3 px-6">
                    <CardTitle className="text-sm font-bold text-slate-900">Value</CardTitle>
                  </CardHeader>
                  <CardContent className="p-6">
                    <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-6">
                      <div className="space-y-2">
                        <Label className="text-xs font-bold text-slate-700 block mb-1">
                          Calculation Type
                        </Label>
                        <div className="space-y-2">
                          <div
                            onClick={() => setValue("discountType", "PERCENTAGE")}
                            className={`flex items-center gap-3 p-3 border-2 rounded-md cursor-pointer transition-all ${
                              discountType === "PERCENTAGE"
                                ? "border-slate-900 bg-slate-50"
                                : "border-slate-200 hover:border-slate-300"
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded-full border bg-white flex items-center justify-center ${
                                discountType === "PERCENTAGE"
                                  ? "border-slate-900 border-4"
                                  : "border-slate-300"
                              }`}
                            />
                            <span
                              className={`text-sm font-bold ${
                                discountType === "PERCENTAGE" ? "text-slate-900" : "text-slate-700"
                              }`}
                            >
                              Percentage
                            </span>
                          </div>
                          <div
                            onClick={() => setValue("discountType", "FIXED_AMOUNT")}
                            className={`flex items-center gap-3 p-3 border-2 rounded-md cursor-pointer transition-all ${
                              discountType === "FIXED_AMOUNT"
                                ? "border-slate-900 bg-slate-50"
                                : "border-slate-200 hover:border-slate-300"
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded-full border bg-white flex items-center justify-center ${
                                discountType === "FIXED_AMOUNT"
                                  ? "border-slate-900 border-4"
                                  : "border-slate-300"
                              }`}
                            />
                            <span
                              className={`text-sm font-bold ${
                                discountType === "FIXED_AMOUNT"
                                  ? "text-slate-900"
                                  : "text-slate-700"
                              }`}
                            >
                              Fixed Amount
                            </span>
                          </div>
                        </div>
                      </div>
                      <div>
                        <Label className="text-xs font-bold text-slate-700 block mb-2">
                          Discount Value
                        </Label>
                        <div className="relative">
                          <Input
                            type="number"
                            step="0.01"
                            min="0.01"
                            max={discountType === "PERCENTAGE" ? "100" : undefined}
                            {...register("discountValue")}
                            className="h-10 text-sm font-semibold border-slate-200 pr-8 !text-black"
                            placeholder="0"
                          />
                          <div className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                            {discountType === "PERCENTAGE" ? "%" : "₹"}
                          </div>
                        </div>
                        <p className="text-xs font-medium text-slate-500 mt-3">
                          Customers will receive{" "}
                          {discountType === "PERCENTAGE" ? `${parsedVal}%` : `₹${parsedVal}`} off
                          {isOnlinePayment ? " when paying online." : " all items in their cart."}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Payment Settings (Online Payment Discount) */}
                {isOnlinePayment && (
                  <Card className="shadow-sm border border-slate-200 rounded-xl bg-white overflow-hidden">
                    <CardHeader className="bg-white border-b border-slate-100 pt-3 pb-3 px-6">
                      <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <CreditCardIcon className="w-4 h-4 text-slate-600" />
                        Payment Settings
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                          <div className="text-[11px] font-semibold text-slate-500">
                            Payment Method
                          </div>
                          <div className="text-sm font-bold text-slate-900 mt-0.5">
                            Online Payment
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                          <div className="text-[11px] font-semibold text-slate-500">
                            Automatically Apply
                          </div>
                          <div className="text-sm font-bold text-emerald-700 mt-0.5">
                            Yes (No code required)
                          </div>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 pt-1">
                        <Controller
                          name="showOnProductCard"
                          control={control}
                          render={({ field }) => (
                            <Checkbox
                              id="show-on-product-card"
                              checked={field.value}
                              onCheckedChange={(checked) => field.onChange(checked === true)}
                              className="mt-0.5 rounded text-slate-900 border-slate-300"
                            />
                          )}
                        />
                        <div className="space-y-1">
                          <Label
                            htmlFor="show-on-product-card"
                            className="text-sm font-bold text-slate-800 cursor-pointer"
                          >
                            Show this discount on product cards
                          </Label>
                          <p className="text-xs text-slate-500">
                            When enabled, the storefront product card can display:{" "}
                            <span className="font-semibold text-slate-800">
                              {productCardPreview}
                            </span>
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Minimum Requirements */}
                <Card className="shadow-sm border border-slate-200 rounded-xl bg-white overflow-hidden">
                  <CardHeader className="bg-white border-b border-slate-100 pt-3 pb-3 px-6 flex flex-row items-center justify-between">
                    <CardTitle className="text-sm font-bold text-slate-900">
                      Minimum Requirements
                    </CardTitle>
                    <Controller
                      name="isMinimumRequirement"
                      control={control}
                      render={({ field }) => (
                        <Switch
                          id="min-requirements"
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          className="data-[state=checked]:bg-slate-900 data-[state=unchecked]:bg-slate-200"
                        />
                      )}
                    />
                  </CardHeader>
                  <CardContent
                    className={`p-6 transition-all duration-300 ${
                      !isMinimumRequirement ? "opacity-40" : ""
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="space-y-2">
                        <Label className="text-xs font-bold text-slate-700">
                          Min. Purchase Amount (₹)
                        </Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          disabled={!isMinimumRequirement}
                          {...register("minPurchase")}
                          className="h-10 text-sm font-semibold border-slate-200 !text-black disabled:bg-slate-50 disabled:text-slate-400"
                          placeholder="Ex: 0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs font-bold text-slate-700">
                          Min. Quantity of items
                        </Label>
                        <Input
                          type="number"
                          min="0"
                          disabled={!isMinimumRequirement}
                          {...register("minQuantity")}
                          className="h-10 text-sm font-semibold border-slate-200 !text-black disabled:bg-slate-50 disabled:text-slate-400"
                          placeholder="Ex: 1"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Customer Restriction */}
                {!isOnlinePayment && (
                  <Card className="shadow-sm border border-slate-200 rounded-xl bg-white overflow-hidden">
                    <CardHeader className="bg-white border-b border-slate-100 pt-3 pb-3 px-6 flex flex-row items-center justify-between">
                      <CardTitle className="text-sm font-bold text-slate-900">
                        Customer Restriction
                      </CardTitle>
                      <Controller
                        name="isRestricted"
                        control={control}
                        render={({ field }) => (
                          <Switch
                            id="restrict-customer"
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            className="data-[state=checked]:bg-slate-900 data-[state=unchecked]:bg-slate-200"
                          />
                        )}
                      />
                    </CardHeader>
                    <CardContent
                      className={`p-6 transition-all duration-300 ${
                        !isRestricted ? "opacity-40" : ""
                      }`}
                    >
                      <div className="space-y-2">
                        <Label className="text-xs font-bold text-slate-700">
                          Assign to Specific Customer
                        </Label>
                        <Controller
                          name="selectedUserId"
                          control={control}
                          render={({ field }) => (
                            <Select
                              disabled={!isRestricted}
                              value={field.value || ""}
                              onValueChange={field.onChange}
                            >
                              <SelectTrigger className="w-full border-slate-200 text-slate-900 text-xs font-semibold">
                                <SelectValue placeholder="Select a customer..." />
                              </SelectTrigger>
                              <SelectContent className="bg-white border border-slate-200 text-slate-900 max-h-48 overflow-y-auto shadow-md">
                                {customersList.map((c: any) => (
                                  <SelectItem key={c.id} value={c.id} className="text-xs font-semibold">
                                    {c.name || c.email} ({c.email})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                        <p className="text-[11px] font-medium text-slate-500 mt-2">
                          If enabled, only the assigned customer will be allowed to use this
                          discount code at checkout.
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Schedule */}
                <Card className="shadow-sm border border-slate-200 rounded-xl bg-white overflow-hidden">
                  <CardHeader className="bg-white border-b border-slate-100 pt-3 pb-3 px-6">
                    <CardTitle className="text-sm font-bold text-slate-900">Schedule</CardTitle>
                  </CardHeader>
                  <CardContent className="p-6 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="space-y-2">
                        <Label className="text-xs font-bold text-slate-700">
                          Start Date & Time
                        </Label>
                        <Input
                          type="datetime-local"
                          {...register("startDate")}
                          className="h-10 text-sm font-semibold border-slate-200 !text-black"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs font-bold text-slate-700">
                          End Date & Time
                        </Label>
                        <Input
                          type="datetime-local"
                          {...register("endDate")}
                          disabled={noEndDate}
                          className="h-10 text-sm font-semibold border-slate-200 !text-black disabled:opacity-50"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-2">
                      <Controller
                        name="noEndDate"
                        control={control}
                        render={({ field }) => (
                          <Switch
                            id="no-end-date"
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            className="data-[state=checked]:bg-slate-900 data-[state=unchecked]:bg-slate-200"
                          />
                        )}
                      />
                      <Label
                        htmlFor="no-end-date"
                        className="text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        No end date
                      </Label>
                    </div>
                  </CardContent>
                </Card>

                {/* Usage Limits */}
                {!isOnlinePayment && (
                  <Card className="shadow-sm border border-slate-200 rounded-xl bg-white overflow-hidden">
                    <CardHeader className="bg-white border-b border-slate-100 pt-3 pb-3 px-6">
                      <CardTitle className="text-sm font-bold text-slate-900">
                        Usage Limits
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <Controller
                            name="limitTotal"
                            control={control}
                            render={({ field }) => (
                              <Checkbox
                                id="limit-total"
                                checked={field.value}
                                onCheckedChange={(checked) => field.onChange(checked === true)}
                                className="rounded text-slate-900 border-slate-300 focus:ring-slate-900"
                              />
                            )}
                          />
                          <Label
                            htmlFor="limit-total"
                            className="text-sm font-bold text-slate-700 cursor-pointer"
                          >
                            Limit total number of uses
                          </Label>
                        </div>
                        {limitTotal && (
                          <div className="pl-6 w-32">
                            <Input
                              {...register("maxUses")}
                              className="h-9 text-sm font-semibold border-slate-200 !text-black"
                              placeholder="e.g. 1000"
                            />
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 pt-2">
                        <Controller
                          name="limitPerCustomer"
                          control={control}
                          render={({ field }) => (
                            <Checkbox
                              id="limit-per-customer"
                              checked={field.value}
                              onCheckedChange={(checked) => field.onChange(checked === true)}
                              className="rounded text-slate-900 border-slate-300 focus:ring-slate-900"
                            />
                          )}
                        />
                        <Label
                          htmlFor="limit-per-customer"
                          className="text-sm font-bold text-slate-700 cursor-pointer"
                        >
                          Limit to one use per customer
                        </Label>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* Right Column - Sidebar Widgets */}
              <div className="space-y-6">
                {/* Storefront Preview */}
                <Card className="shadow-sm border border-slate-200 rounded-xl bg-white overflow-hidden">
                  <div className="bg-black text-white px-5 py-3">
                    <h3 className="text-sm font-bold text-center">Storefront Preview</h3>
                  </div>
                  <CardContent className="p-0">
                    <div className="p-5 space-y-3">
                      {isOnlinePayment && showOnProductCard && (
                        <div className="rounded-md bg-emerald-50 border border-emerald-200 px-3 py-2 text-center">
                          <Badge
                            variant="outline"
                            className="bg-white text-emerald-700 border-emerald-300 text-[11px] font-bold gap-1"
                          >
                            <SparklesIcon className="w-3 h-3" />
                            {productCardPreview}
                          </Badge>
                        </div>
                      )}
                      <div className="flex justify-between items-center text-xs font-semibold text-slate-500">
                        <span>Cart Subtotal</span>
                        <span className="text-slate-900">₹{subtotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs font-bold text-slate-900">
                        <span>Discount Applied</span>
                        <span>-₹{discountApplied.toFixed(2)}</span>
                      </div>
                      <div className="pt-3 border-t border-slate-100 flex justify-between items-center">
                        <span className="text-lg font-black text-slate-900">Total</span>
                        <span className="text-lg font-black text-slate-900">₹{total.toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="px-5 pb-5 text-center">
                      <p className="text-[11px] italic font-medium text-slate-500">
                        {isOnlinePayment
                          ? '"Automatically applied when the customer selects Online Payment."'
                          : '"This discount will be applied at checkout to eligible orders."'}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                {/* Summary */}
                <Card className="shadow-sm border border-slate-200 rounded-xl bg-white overflow-hidden">
                  <CardContent className="p-5">
                    <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2 mb-4">
                      <CheckCircle2Icon className="w-4 h-4 text-slate-400" /> Summary
                    </h3>
                    <ul className="space-y-3">
                      <li className="flex items-start gap-2.5 text-[11px] font-semibold text-slate-600">
                        <TagIcon className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <span>
                          Category:{" "}
                          {DISCOUNT_CATEGORY_LABELS[discountCategory] || "Coupon"} (
                          {isActive ? "Active" : "Inactive"})
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5 text-[11px] font-semibold text-slate-600">
                        <ClockIcon className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <span>
                          Active from {formatDate(startDate)}
                          {!noEndDate && endDate ? ` to ${formatDate(endDate)}` : ""}
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5 text-[11px] font-semibold text-slate-600">
                        <PercentIcon className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <span>
                          {discountType === "PERCENTAGE" ? `${parsedVal}%` : `₹${parsedVal}`} off
                          {isOnlinePayment ? " on online payment" : " eligible orders"}
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5 text-[11px] font-semibold text-slate-600">
                        <CircleDollarSignIcon className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <span>
                          {isMinimumRequirement
                            ? `Minimum purchase of ₹${parseFloat(minPurchase) || 0}`
                            : "No minimum purchase requirement"}
                        </span>
                      </li>
                      {!isOnlinePayment && (
                        <li className="flex items-start gap-2.5 text-[11px] font-semibold text-slate-600">
                          <UsersIcon className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                          <span>
                            {isRestricted && selectedUserId
                              ? `Restricted to customer: ${
                                  customersList.find((c: any) => c.id === selectedUserId)?.name ||
                                  selectedUserId
                                }`
                              : "Available to all customers"}
                          </span>
                        </li>
                      )}
                      {!isOnlinePayment && (
                        <li className="flex items-start gap-2.5 text-[11px] font-semibold text-slate-600">
                          <TagIcon className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                          <span>
                            {limitTotal ? `Limited to ${maxUses} total uses` : "Unlimited total uses"}
                          </span>
                        </li>
                      )}
                    </ul>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}

