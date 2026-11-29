"use client"

import React, { useState, useEffect } from "react"
import { useForm, UseFormRegister, UseFormSetValue, UseFormWatch } from "react-hook-form"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import axios from "axios"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Combobox } from "@/components/ui/combobox"
import { DeleteConfirmDialog } from "@/components/shared/delete-confirm-dialog"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { PlusIcon, Pencil, Trash2, Truck, ShieldCheck } from "lucide-react"
import { toast } from "sonner"

type ShippingChargeMode = "FIXED" | "DISTANCE"

interface ConfigurationFormValues {
  shipping_enabled: boolean
  free_delivery_enabled: boolean
  free_delivery_min_amount: number
  shipping_charge: number
  shipping_charge_mode: ShippingChargeMode
  tax_enabled: boolean
  tax_rate: number
  prices_include_tax: boolean
}

const defaultFormValues: ConfigurationFormValues = {
  shipping_enabled: true,
  free_delivery_enabled: true,
  free_delivery_min_amount: 600.00,
  shipping_charge: 79.00,
  shipping_charge_mode: "FIXED",
  tax_enabled: true,
  tax_rate: 5.00,
  prices_include_tax: true,
}

function formatShippingMode(mode?: string) {
  return String(mode || "FIXED").toUpperCase() === "DISTANCE" ? "Distance" : "Fixed"
}

function validateConfigurationValues(v: ConfigurationFormValues): ConfigurationFormValues | null {
  const minAmount = Number(v.free_delivery_min_amount)
  const charge = Number(v.shipping_charge)
  const taxRate = Number(v.tax_rate)

  if (isNaN(minAmount) || minAmount < 0) {
    toast.error("Please enter a valid non-negative free delivery threshold amount.")
    return null
  }
  if (isNaN(charge) || charge < 0) {
    toast.error("Please enter a valid non-negative shipping charge.")
    return null
  }
  if (isNaN(taxRate) || taxRate < 0 || taxRate > 100) {
    toast.error("Please enter a valid tax rate between 0 and 100.")
    return null
  }

  return {
    shipping_enabled: Boolean(v.shipping_enabled),
    free_delivery_enabled: Boolean(v.free_delivery_enabled),
    free_delivery_min_amount: minAmount,
    shipping_charge: charge,
    shipping_charge_mode: v.shipping_charge_mode === "DISTANCE" ? "DISTANCE" : "FIXED",
    tax_enabled: Boolean(v.tax_enabled),
    tax_rate: taxRate,
    prices_include_tax: Boolean(v.prices_include_tax),
  }
}

interface ConfigurationFormFieldsProps {
  register: UseFormRegister<ConfigurationFormValues>
  watch: UseFormWatch<ConfigurationFormValues>
  setValue: UseFormSetValue<ConfigurationFormValues>
}

function ConfigurationFormFields({ register, watch, setValue }: ConfigurationFormFieldsProps) {
  return (
    <div className="space-y-3 py-1">
      <div className="rounded-lg border border-slate-200/80 p-3 space-y-3 bg-slate-50/40">
        <div className="flex items-center justify-between">
          <div>
            <Label className="text-xs font-semibold">Enable Shipping Service</Label>
            <p className="text-[11px] text-muted-foreground">Toggle shipping calculation across checkout.</p>
          </div>
          <Switch
            checked={watch("shipping_enabled")}
            onCheckedChange={(checked) => setValue("shipping_enabled", checked)}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">Shipping Charge Mode</Label>
          <Combobox
            searchable={false}
            value={watch("shipping_charge_mode")}
            onValueChange={(value) => setValue("shipping_charge_mode", value as ShippingChargeMode)}
            options={[
              { value: "FIXED", label: "Fixed" },
              { value: "DISTANCE", label: "Distance" },
            ]}
          />
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-slate-200/70">
          <div>
            <Label className="text-xs font-semibold">Enable Free Delivery Threshold</Label>
            <p className="text-[11px] text-muted-foreground">Waive shipping above minimum cart total.</p>
          </div>
          <Switch
            checked={watch("free_delivery_enabled")}
            onCheckedChange={(checked) => setValue("free_delivery_enabled", checked)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Min Free Order (₹)</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              placeholder="600.00"
              {...register("free_delivery_min_amount", { valueAsNumber: true })}
              className="w-full h-9 text-xs bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Shipping Charge (₹)</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              placeholder="79.00"
              {...register("shipping_charge", { valueAsNumber: true })}
              className="w-full h-9 text-xs bg-white"
            />
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200/80 p-3 space-y-3 bg-slate-50/40">
        <div className="flex items-center justify-between">
          <div>
            <Label className="text-xs font-semibold">Enable Tax</Label>
            <p className="text-[11px] text-muted-foreground">Apply tax calculation to storefront orders.</p>
          </div>
          <Switch
            checked={watch("tax_enabled")}
            onCheckedChange={(checked) => setValue("tax_enabled", checked)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 items-center">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Tax Rate (%)</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              max="100"
              placeholder="5.00"
              {...register("tax_rate", { valueAsNumber: true })}
              className="w-full h-9 text-xs bg-white"
            />
          </div>

          <div className="flex items-center justify-between pt-5">
            <Label className="text-xs font-semibold">Prices Include Tax</Label>
            <Switch
              checked={watch("prices_include_tax")}
              onCheckedChange={(checked) => setValue("prices_include_tax", checked)}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

// ----------------------------------------------------------------------
// 1. Separate Create Dialog Component
// ----------------------------------------------------------------------
interface CreateConfigurationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function CreateConfigurationDialog({ open, onOpenChange }: CreateConfigurationDialogProps) {
  const queryClient = useQueryClient()
  const { register, watch, setValue, reset, getValues } = useForm<ConfigurationFormValues>({
    defaultValues: defaultFormValues,
  })

  useEffect(() => {
    if (open) {
      reset(defaultFormValues)
    }
  }, [open, reset])

  const createMutation = useMutation({
    mutationFn: async (payload: ConfigurationFormValues) => {
      const response = await axios.post("/api/settings/shipping", payload)
      return response.data
    },
    onSuccess: () => {
      toast.success("Configuration created successfully!")
      queryClient.invalidateQueries({ queryKey: ["settings-shipping"] })
      onOpenChange(false)
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error || err.message || "Failed to create configuration"
      toast.error(msg)
    }
  })

  const handleCreate = () => {
    const validated = validateConfigurationValues(getValues())
    if (!validated) return
    createMutation.mutate(validated)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onInteractOutside={(e) => e.preventDefault()}
        className="sm:max-w-md bg-white border rounded-xl overflow-hidden max-h-[90vh] overflow-y-auto"
      >
        <DialogHeader className="min-w-0">
          <DialogTitle className="text-base font-bold">Add Store Configuration</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Configure shipping mode, free delivery threshold, and tax settings.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleCreate()
          }}
          className="space-y-3 py-1 min-w-0 w-full"
        >
          <ConfigurationFormFields register={register} watch={watch} setValue={setValue} />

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
              disabled={createMutation.isPending}
              className="h-8 text-xs"
            >
              {createMutation.isPending ? "Creating..." : "Create Configuration"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ----------------------------------------------------------------------
// 2. Separate Edit Dialog Component
// ----------------------------------------------------------------------
interface EditConfigurationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  setting: any
}

function EditConfigurationDialog({ open, onOpenChange, setting }: EditConfigurationDialogProps) {
  const queryClient = useQueryClient()
  const { register, watch, setValue, reset, getValues } = useForm<ConfigurationFormValues>({
    defaultValues: defaultFormValues,
  })

  useEffect(() => {
    if (setting) {
      reset({
        shipping_enabled: setting.shipping_enabled !== false,
        free_delivery_enabled: setting.free_delivery_enabled !== false,
        free_delivery_min_amount: Number(setting.free_delivery_min_amount ?? 600.00),
        shipping_charge: Number(setting.shipping_charge ?? 79.00),
        shipping_charge_mode: setting.shipping_charge_mode === "DISTANCE" ? "DISTANCE" : "FIXED",
        tax_enabled: setting.tax_enabled !== false,
        tax_rate: Number(setting.tax_rate ?? 5.00),
        prices_include_tax: setting.prices_include_tax !== false,
      })
    }
  }, [setting, reset])

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: ConfigurationFormValues }) => {
      const response = await axios.put(`/api/settings/shipping/${id}`, payload)
      return response.data
    },
    onSuccess: () => {
      toast.success("Configuration updated successfully!")
      queryClient.invalidateQueries({ queryKey: ["settings-shipping"] })
      onOpenChange(false)
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error || err.message || "Failed to update configuration"
      toast.error(msg)
    }
  })

  const handleUpdate = () => {
    if (!setting?.id) {
      toast.error("No configuration selected for update!")
      return
    }
    const validated = validateConfigurationValues(getValues())
    if (!validated) return
    updateMutation.mutate({ id: setting.id, payload: validated })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onInteractOutside={(e) => e.preventDefault()}
        className="sm:max-w-md bg-white border rounded-xl overflow-hidden max-h-[90vh] overflow-y-auto"
      >
        <DialogHeader className="min-w-0">
          <DialogTitle className="text-base font-bold">
            Edit Store Configuration #{setting?.id}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Update shipping mode, free delivery threshold, and tax settings.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleUpdate()
          }}
          className="space-y-3 py-1 min-w-0 w-full"
        >
          <ConfigurationFormFields register={register} watch={watch} setValue={setValue} />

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
              disabled={updateMutation.isPending}
              className="h-8 text-xs"
            >
              {updateMutation.isPending ? "Updating..." : "Update Configuration"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ----------------------------------------------------------------------
// 3. Main Configuration Tab Component
// ----------------------------------------------------------------------
export function ShippingSettingsTab() {
  const queryClient = useQueryClient()
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingSetting, setEditingSetting] = useState<any | null>(null)
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null)

  const { data: settingsResponse, isLoading } = useQuery({
    queryKey: ["settings-shipping"],
    queryFn: async () => {
      const response = await axios.get("/api/settings/shipping")
      return response.data
    }
  })

  const settings = settingsResponse?.settings || []

  const createDefaultMutation = useMutation({
    mutationFn: async (payload: ConfigurationFormValues) => {
      const response = await axios.post("/api/settings/shipping", payload)
      return response.data
    },
    onSuccess: () => {
      toast.success("Default configuration initialized!")
      queryClient.invalidateQueries({ queryKey: ["settings-shipping"] })
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error || err.message || "Failed to initialize default configuration"
      toast.error(msg)
    }
  })

  const toggleMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: Record<string, boolean> }) => {
      const response = await axios.put(`/api/settings/shipping/${id}`, payload)
      return response.data
    },
    onSuccess: () => {
      toast.success("Configuration status updated!")
      queryClient.invalidateQueries({ queryKey: ["settings-shipping"] })
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error || err.message || "Failed to update status"
      toast.error(msg)
    }
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await axios.delete(`/api/settings/shipping/${id}`)
      return response.data
    },
    onSuccess: () => {
      toast.success("Configuration deleted successfully!")
      queryClient.invalidateQueries({ queryKey: ["settings-shipping"] })
      setDeleteTargetId(null)
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error || err.message || "Failed to delete configuration"
      toast.error(msg)
    }
  })

  const formatCurrency = (amount: number | string) => {
    const num = Number(amount)
    return isNaN(num) ? "₹0.00" : `₹${num.toFixed(2)}`
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <Card className="shadow-sm border border-slate-200 rounded-xl bg-white">
        <CardHeader className="pb-4 border-b border-slate-100 flex flex-row items-center justify-between flex-wrap gap-4">
          <div>
            <CardTitle className="text-sm font-bold text-slate-950 flex items-center gap-2">
              <Truck className="h-4 w-4 text-emerald-600" />
              Shipping & Tax Configuration
            </CardTitle>
            <CardDescription className="text-sm text-slate-500">
              Manage shipping charge modes, free delivery thresholds, and storefront tax settings.
            </CardDescription>
          </div>
          <Button
            onClick={() => setIsCreateOpen(true)}
            className="text-xs font-semibold text-white bg-black hover:bg-black/90 shadow-sm"
          >
            <PlusIcon className="h-4 w-4 mr-1.5" /> Add Configuration
          </Button>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-[#f8fafc]">
                <TableRow className="border-b border-slate-100 hover:bg-transparent">
                  <TableHead className="h-11 text-xs font-semibold text-slate-600 pl-6">Id</TableHead>
                  <TableHead className="h-11 text-xs font-semibold text-slate-600">Shipping Status</TableHead>
                  <TableHead className="h-11 text-xs font-semibold text-slate-600">Charge Mode</TableHead>
                  <TableHead className="h-11 text-xs font-semibold text-slate-600">Free Delivery</TableHead>
                  <TableHead className="h-11 text-xs font-semibold text-slate-600">Min Free Order</TableHead>
                  <TableHead className="h-11 text-xs font-semibold text-slate-600">Shipping Charge</TableHead>
                  <TableHead className="h-11 text-xs font-semibold text-slate-600">Tax</TableHead>
                  <TableHead className="h-11 text-xs font-semibold text-slate-600">Price Mode</TableHead>
                  <TableHead className="h-11 text-xs font-semibold text-slate-600">Last Updated</TableHead>
                  <TableHead className="h-11 text-xs font-semibold text-slate-600 text-center pr-6">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="p-8 text-center text-xs font-semibold text-slate-400">
                      Loading configuration...
                    </TableCell>
                  </TableRow>
                ) : settings.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="p-10 text-center">
                      <div className="max-w-md mx-auto space-y-3">
                        <Truck className="h-10 w-10 text-slate-300 mx-auto" />
                        <p className="text-xs font-bold text-slate-700">No Configuration Found</p>
                        <p className="text-[11px] text-slate-400">
                          Create a configuration profile or initialize standard storefront defaults.
                        </p>
                        <Button
                          onClick={() => createDefaultMutation.mutate(defaultFormValues)}
                          disabled={createDefaultMutation.isPending}
                          className="text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 mr-1.5" /> Initialize Default Settings
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  settings.map((item: any) => {
                    const updatedAt = item.updated_at
                      ? new Date(item.updated_at).toLocaleString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "N/A"

                    return (
                      <TableRow key={item.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                        <TableCell className="py-4 pl-6">
                          <span className="text-sm font-semibold text-slate-800">#{item.id}</span>
                        </TableCell>

                        <TableCell className="py-4">
                          <div className="flex items-center gap-2">
                            <Switch
                              size="sm"
                              checked={item.shipping_enabled !== false}
                              disabled={toggleMutation.isPending}
                              onCheckedChange={(checked) => {
                                toggleMutation.mutate({ id: item.id, payload: { shipping_enabled: checked } })
                              }}
                            />
                            <Badge
                              variant="outline"
                              className={`text-[11px] font-medium rounded px-2 py-0.5 capitalize ${
                                item.shipping_enabled !== false
                                  ? "text-emerald-600 bg-emerald-50 border-emerald-200"
                                  : "text-slate-400 bg-slate-50 border-slate-200"
                              }`}
                            >
                              {item.shipping_enabled !== false ? "Enabled" : "Disabled"}
                            </Badge>
                          </div>
                        </TableCell>

                        <TableCell className="py-4">
                          <Badge variant="outline" className="text-[11px] font-medium capitalize text-slate-700 bg-slate-50 border-slate-200">
                            {formatShippingMode(item.shipping_charge_mode)}
                          </Badge>
                        </TableCell>

                        <TableCell className="py-4">
                          <div className="flex items-center gap-2">
                            <Switch
                              size="sm"
                              checked={item.free_delivery_enabled !== false}
                              disabled={toggleMutation.isPending}
                              onCheckedChange={(checked) => {
                                toggleMutation.mutate({ id: item.id, payload: { free_delivery_enabled: checked } })
                              }}
                            />
                            <Badge
                              variant="outline"
                              className={`text-[11px] font-medium rounded px-2 py-0.5 capitalize ${
                                item.free_delivery_enabled !== false
                                  ? "text-blue-600 bg-blue-50 border-blue-200"
                                  : "text-slate-400 bg-slate-50 border-slate-200"
                              }`}
                            >
                              {item.free_delivery_enabled !== false ? "Active" : "Off"}
                            </Badge>
                          </div>
                        </TableCell>

                        <TableCell className="py-4">
                          <span className="text-sm font-semibold text-slate-900">
                            {formatCurrency(item.free_delivery_min_amount)}
                          </span>
                        </TableCell>

                        <TableCell className="py-4">
                          <span className="text-sm font-semibold text-slate-900">
                            {formatCurrency(item.shipping_charge)}
                          </span>
                        </TableCell>

                        <TableCell className="py-4">
                          <div className="flex items-center gap-2">
                            <Switch
                              size="sm"
                              checked={item.tax_enabled !== false}
                              disabled={toggleMutation.isPending}
                              onCheckedChange={(checked) => {
                                toggleMutation.mutate({ id: item.id, payload: { tax_enabled: checked } })
                              }}
                            />
                            <span className="text-xs font-semibold text-slate-700">
                              {Number(item.tax_rate ?? 0).toFixed(2)}%
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="py-4">
                          <Badge variant="outline" className="text-[11px] font-medium capitalize text-slate-700 bg-slate-50 border-slate-200">
                            {item.prices_include_tax !== false ? "Tax Included" : "Tax Excluded"}
                          </Badge>
                        </TableCell>

                        <TableCell className="py-4">
                          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">{updatedAt}</span>
                        </TableCell>

                        <TableCell className="py-4 text-center pr-6">
                          <div className="flex justify-center gap-1.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setEditingSetting(item)}
                              className="h-9 w-9 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              disabled={deleteMutation.isPending}
                              onClick={() => setDeleteTargetId(item.id)}
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <CreateConfigurationDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
      />

      <EditConfigurationDialog
        open={!!editingSetting}
        onOpenChange={(open) => {
          if (!open) setEditingSetting(null)
        }}
        setting={editingSetting}
      />

      <DeleteConfirmDialog
        isOpen={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={() => {
          if (deleteTargetId !== null) deleteMutation.mutate(deleteTargetId)
        }}
        title="Delete Configuration"
        itemName={deleteTargetId !== null ? `Configuration #${deleteTargetId}` : undefined}
        isPending={deleteMutation.isPending}
      />
    </div>
  )
}
