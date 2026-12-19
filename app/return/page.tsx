"use client"

import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import {
  RotateCcw,
  Package,
  Search,
  Plus,
  RefreshCcw,
  ChevronLeft,
  ChevronRight,
  Activity,
  CheckCircle2,
  ExternalLink,
  Loader2,
  AlertTriangle
} from "lucide-react"
import React, { useState, useMemo, useEffect } from "react"
import { useForm } from "react-hook-form"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { PICKUP_STATUSES, RETURN_PICKUP_LABELS, RETURN_WINDOW_DAYS, displayShipmentStatus } from "@/lib/orderRules"

interface CreateReturnFormValues {
  orderId: string
  warehouseId: string
  weight: string
  length: string
  breadth: string
  height: string
  remarks: string
}

const defaultReturnValues: CreateReturnFormValues = {
  orderId: "",
  warehouseId: "",
  weight: "",
  length: "",
  breadth: "",
  height: "",
  remarks: ""
}

/** An order that a return can be created for now (from /api/returns/eligible-orders). */
interface EligibleOrder {
  id: string
  displayId: string
  customerName: string
  city: string | null
  pincode: string | null
  grandTotal: number
  paymentMethod: "COD" | "Online"
  deliveredAt: string
  forwardShipmentId: number
  warehouseId: number | null
  returnDeadline: string
  hoursLeft: number
  daysLeft: number
}

const timeLeftText = (o: EligibleOrder) =>
  o.hoursLeft >= 24 ? `${o.daysLeft} days left` : `${o.hoursLeft} h left`

export default function ReturnShipmentsPage() {
  const queryClient = useQueryClient()
  const router = useRouter()
  const [currentPage, setCurrentPage] = useState(1)
  const [limit] = useState(10)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)

  const { register, handleSubmit, reset, setValue, watch } = useForm<CreateReturnFormValues>({
    defaultValues: defaultReturnValues
  })

  const selectedOrderId = watch("orderId")
  const selectedWarehouseId = watch("warehouseId")

  useEffect(() => {
    if (!isCreateModalOpen) reset(defaultReturnValues)
  }, [isCreateModalOpen, reset])

  // Fetch Return Shipments (type=Reverse), filtered by pickup_status (the progress field of a return)
  const { data: shipmentsData, isLoading, refetch } = useQuery({
    queryKey: ["returnShipments", currentPage, statusFilter, searchQuery],
    queryFn: async () => {
      let url = `/api/shipments?type=Reverse&page=${currentPage}&limit=${limit}`
      if (statusFilter !== "all") url += `&pickupStatus=${encodeURIComponent(statusFilter)}`
      if (searchQuery.trim()) url += `&q=${encodeURIComponent(searchQuery)}`

      const res = await fetch(url)
      if (!res.ok) throw new Error("Failed to fetch return shipments")
      return res.json()
    },
    placeholderData: (prev) => prev,
    staleTime: 5000
  })

  const shipmentsList = shipmentsData?.shipments || []
  const totalCount = shipmentsData?.totalCount || 0

  // Counts of ALL returns (not only this page)
  const { data: statsData, refetch: refetchStats } = useQuery({
    queryKey: ["returnStats"],
    queryFn: async () => {
      const res = await fetch("/api/returns/stats")
      if (!res.ok) throw new Error("Failed to fetch return counts")
      return res.json()
    },
    staleTime: 5000
  })
  const byPickup: Record<string, number> = statsData?.byPickupStatus || {}
  const countOf = (...keys: string[]) => keys.reduce((sum, k) => sum + (byPickup[k] || 0), 0)

  // Orders a return can be created for now (delivered, inside the return window, no active return)
  const { data: eligibleData, isLoading: loadingEligible, error: eligibleError } = useQuery({
    queryKey: ["returnEligibleOrders"],
    queryFn: async () => {
      const res = await fetch("/api/returns/eligible-orders")
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Failed to load orders that can be returned")
      return data
    },
    enabled: isCreateModalOpen
  })
  const eligibleOrders: EligibleOrder[] = eligibleData?.orders || []

  // Fetch warehouses
  const { data: warehousesData } = useQuery({
    queryKey: ["warehousesList"],
    queryFn: async () => {
      const res = await fetch("/api/settings/warehouses")
      if (!res.ok) throw new Error("Failed to fetch warehouses")
      return res.json()
    },
    enabled: isCreateModalOpen
  })
  const warehousesList = warehousesData?.warehouses || []

  const selectedOrderObj = useMemo(() => {
    return eligibleOrders.find((o) => o.id === selectedOrderId)
  }, [eligibleOrders, selectedOrderId])

  // No warehouse chosen = the server uses the forward shipment's warehouse, else the default one.
  const selectedWarehouseObj = useMemo(() => {
    if (selectedWarehouseId) return warehousesList.find((w: any) => String(w.id) === String(selectedWarehouseId))
    return warehousesList.find((w: any) => w.is_default)
  }, [warehousesList, selectedWarehouseId])

  const handleSelectOrder = (orderId: string) => {
    setValue("orderId", orderId)
    const ord = eligibleOrders.find((o) => o.id === orderId)
    const forwardWh = ord?.warehouseId ? warehousesList.find((w: any) => String(w.id) === String(ord.warehouseId)) : null
    setValue("warehouseId", forwardWh ? String(forwardWh.id) : "")
  }

  // Read-only check: can a courier pick up from the customer and bring it to the warehouse?
  const customerPincode = selectedOrderObj?.pincode || ""
  const warehousePincode = selectedWarehouseObj?.pincode ? String(selectedWarehouseObj.pincode) : ""
  const pkgWeight = watch("weight") || "0.5"
  const { data: serviceabilityResponse, isLoading: loadingServiceability, error: serviceabilityError } = useQuery({
    queryKey: ["reverseServiceability", customerPincode, warehousePincode, pkgWeight],
    queryFn: async () => {
      const res = await fetch(`/api/shipments/serviceability?pickup_postcode=${encodeURIComponent(customerPincode)}&delivery_postcode=${encodeURIComponent(warehousePincode)}&weight=${encodeURIComponent(pkgWeight)}&cod=0&is_return=1`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Failed to check reverse serviceability")
      return data
    },
    enabled: Boolean(isCreateModalOpen && customerPincode && warehousePincode),
    retry: false
  })
  const serviceableCount = useMemo(() => {
    const list = serviceabilityResponse?.data?.data?.available_courier_companies || []
    return list.filter((c: any) => c.blocked !== 1).length
  }, [serviceabilityResponse])

  // Create the return at Shiprocket (pickup = customer, delivery = warehouse) through the order route
  const createMutation = useMutation({
    mutationFn: async ({ orderId, body }: { orderId: string; body: Record<string, unknown> }) => {
      const res = await fetch(`/api/orders/${orderId}/shipments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Failed to create return shipment")
      return data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["returnShipments"] })
      queryClient.invalidateQueries({ queryKey: ["returnStats"] })
      queryClient.invalidateQueries({ queryKey: ["returnEligibleOrders"] })
      setIsCreateModalOpen(false)
      const createdId = data.shipment?.id
      if (createdId) {
        toast.success(`Return #SHP-${createdId} created at Shiprocket. Assign a courier with "Ship Now".`)
        router.push(`/shipments/${createdId}`)
      } else if (data.warning) {
        toast.warning(data.warning)
      } else {
        toast.success("Return shipment created at Shiprocket.")
      }
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to create return shipment")
    }
  })

  const onSubmitCreateReturn = (data: CreateReturnFormValues) => {
    if (createMutation.isPending) return
    if (!data.orderId || !selectedOrderObj) {
      toast.error("Please select an order")
      return
    }
    if (!data.weight || parseFloat(data.weight) <= 0) {
      toast.error("Please enter a valid weight")
      return
    }
    createMutation.mutate({
      orderId: data.orderId,
      body: {
        shipmentType: "Reverse",
        parentShipmentId: selectedOrderObj.forwardShipmentId,
        ...(data.warehouseId ? { warehouseId: data.warehouseId } : {}),
        weight: data.weight,
        length: data.length,
        breadth: data.breadth,
        height: data.height,
        remarks: data.remarks
      }
    })
  }

  // Helper styles for Shipment Status
  const getStatusStyles = (status: string) => {
    switch (status) {
      case 'Pending':
        return { bg: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' }
      case 'Ready To Ship':
      case 'AWB Generated':
      case 'Pickup Scheduled':
        return { bg: 'bg-blue-50 text-blue-700 border-blue-200', dot: 'bg-blue-500' }
      case 'Picked Up':
      case 'In Transit':
      case 'Reached Destination Hub':
      case 'Out For Delivery':
        return { bg: 'bg-purple-50 text-purple-700 border-purple-200', dot: 'bg-purple-500' }
      case 'Delivered':
      case 'Returned To Warehouse':
        return { bg: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' }
      case 'Cancelled':
        return { bg: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400' }
      case 'RTO':
        return { bg: 'bg-orange-50 text-orange-700 border-orange-200', dot: 'bg-orange-500' }
      case 'Lost':
        return { bg: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' }
      case 'Damaged':
        return { bg: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200', dot: 'bg-fuchsia-500' }
      default:
        return { bg: 'bg-red-50 text-red-700 border-red-200', dot: 'bg-red-500' }
    }
  }

  const pickupLabel = (value: string | null | undefined) =>
    RETURN_PICKUP_LABELS[(value || 'Pending') as keyof typeof RETURN_PICKUP_LABELS] || value || 'Pending'

  const handleClearFilters = () => {
    setSearchQuery("")
    setStatusFilter("all")
    setCurrentPage(1)
  }

  const totalPages = Math.ceil(totalCount / limit)

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-white flex flex-col h-screen overflow-hidden">
        <SiteHeader />
        <div className="flex-1 overflow-y-auto p-8">

          {/* Heading */}
          <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#0f172a]">
                Return Shipments
              </h1>
              <Breadcrumb className="mt-1.5">
                <BreadcrumbList className="text-xs font-medium">
                  <BreadcrumbItem>
                    <BreadcrumbLink href="/orders">Sales</BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage className="font-semibold text-slate-900">Return Shipments</BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </div>
            <div className="flex items-center gap-3">
              <Button
                onClick={() => { refetch(); refetchStats() }}
                variant="outline"
                className="bg-white hover:bg-slate-50 border border-slate-200/80 text-slate-700 text-xs font-semibold rounded-md px-3.5 h-9 shadow-2xs cursor-pointer"
              >
                <RefreshCcw className="mr-2 h-3.5 w-3.5" /> Refresh
              </Button>
              <Button
                onClick={() => setIsCreateModalOpen(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-9 px-4 rounded-md gap-2 shadow-xs cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Create Return Shipment
              </Button>
            </div>
          </div>

          {/* Top Level Metric Dashboard (all returns) */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
            <Card className="border border-slate-200/80 bg-white shadow-2xs rounded-xl">
              <CardContent className="p-4 flex items-center gap-4">
                <div className="p-3 rounded-lg bg-indigo-50 text-indigo-700">
                  <RotateCcw className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 tracking-wider">Total Returns</p>
                  <p className="text-xl font-bold text-slate-900">{statsData?.total ?? 0}</p>
                  <p className="text-[10px] font-semibold text-slate-400">
                    Cancelled {countOf('Cancelled')} · Failed {countOf('Failed')}
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card className="border border-slate-200/80 bg-white shadow-2xs rounded-xl">
              <CardContent className="p-4 flex items-center gap-4">
                <div className="p-3 rounded-lg bg-amber-50 text-amber-600">
                  <Activity className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 tracking-wider">Pickup Scheduled</p>
                  <p className="text-xl font-bold text-slate-900">{countOf('Scheduled', 'Pickup Requested')}</p>
                </div>
              </CardContent>
            </Card>
            <Card className="border border-slate-200/80 bg-white shadow-2xs rounded-xl">
              <CardContent className="p-4 flex items-center gap-4">
                <div className="p-3 rounded-lg bg-purple-50 text-purple-600">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 tracking-wider">In Reverse Transit</p>
                  <p className="text-xl font-bold text-slate-900">{countOf('Picked Up', 'In Transit')}</p>
                </div>
              </CardContent>
            </Card>
            <Card className="border border-slate-200/80 bg-white shadow-2xs rounded-xl">
              <CardContent className="p-4 flex items-center gap-4">
                <div className="p-3 rounded-lg bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 tracking-wider">Returned to Warehouse</p>
                  <p className="text-xl font-bold text-slate-900">{countOf('Delivered to Warehouse')}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Unified Card with Header Toolbar & Table */}
          <Card className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden mb-6">
            <div className="p-4 px-6 border-b border-slate-200/80 flex items-center justify-between flex-wrap gap-4">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                {/* Search query */}
                <div className="relative w-full sm:w-64">
                  <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                    placeholder="AWB or Tracking Number..."
                    className="pl-8 text-xs border-slate-200 bg-slate-50/50 !text-black h-9 rounded-lg"
                  />
                </div>

                {/* Pickup Status Filter */}
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200/80 px-3 py-1 rounded-lg h-9">
                  <span className="text-[10px] font-bold text-slate-400">Pickup:</span>
                  <Select value={statusFilter} onValueChange={(val: any) => { setStatusFilter(val); setCurrentPage(1); }}>
                    <SelectTrigger className="border-0 bg-transparent p-0 h-auto shadow-none font-bold text-slate-900 focus-visible:ring-0 focus-visible:ring-offset-0 focus:ring-0 text-[11px] gap-1">
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-slate-200 text-slate-900 shadow-md">
                      <SelectItem value="all" className="text-xs font-semibold">All Statuses</SelectItem>
                      {PICKUP_STATUSES.map((s) => (
                        <SelectItem key={s} value={s} className="text-xs font-semibold">{RETURN_PICKUP_LABELS[s]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {(searchQuery || statusFilter !== "all") && (
                <Button
                  onClick={handleClearFilters}
                  variant="ghost"
                  className="text-xs font-bold text-red-600 hover:text-red-700 h-9"
                >
                  Clear Filters
                </Button>
              )}
            </div>

            {isLoading ? (
              <div className="py-24 text-center">
                <Loader2 className="h-8 w-8 text-blue-600 animate-spin mx-auto mb-3" />
                <p className="text-xs font-semibold text-slate-500">Loading return shipments information...</p>
              </div>
            ) : shipmentsList.length === 0 ? (
              <div className="py-24 text-center">
                <RotateCcw className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                <p className="text-xs font-semibold text-slate-400">No return shipments found matching filters.</p>
              </div>
            ) : (
              <div className="overflow-auto max-h-[calc(100vh-320px)] min-h-[350px] relative">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow className="hover:bg-transparent border-b border-slate-200/80">
                      <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-bold text-slate-500 tracking-wider border-b border-slate-200/80 shadow-2xs">Return ID</TableHead>
                      <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-bold text-slate-500 tracking-wider border-b border-slate-200/80 shadow-2xs">Order ID</TableHead>
                      <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-bold text-slate-500 tracking-wider border-b border-slate-200/80 shadow-2xs">Customer</TableHead>
                      <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-bold text-slate-500 tracking-wider border-b border-slate-200/80 shadow-2xs">Courier & Reverse AWB</TableHead>
                      <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-bold text-slate-500 tracking-wider border-b border-slate-200/80 shadow-2xs">Return Status</TableHead>
                      <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-bold text-slate-500 tracking-wider border-b border-slate-200/80 shadow-2xs">Pickup Status</TableHead>
                      <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-bold text-slate-500 tracking-wider border-b border-slate-200/80 shadow-2xs">Initiated Date</TableHead>
                      <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-bold text-slate-500 tracking-wider border-b border-slate-200/80 shadow-2xs text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shipmentsList.map((shp: any) => {
                      const status = displayShipmentStatus({
                        shipment_type: shp.shipmentType,
                        shipment_status: shp.shipmentStatus,
                        pickup_status: shp.pickupStatus
                      })
                      const colors = getStatusStyles(status)
                      return (
                        <TableRow key={shp.id} className="border-b border-slate-100 hover:bg-slate-50/60 transition-colors h-14">
                          <TableCell className="py-3.5 font-bold text-xs text-slate-900">
                            RET-{shp.id}
                            {!shp.shiprocketOrderId && (
                              <Badge
                                variant="outline"
                                title="This return was saved only in the CMS. No return order exists at Shiprocket."
                                className="ml-2 text-[9px] font-bold bg-amber-50 text-amber-700 border-amber-200"
                              >
                                Not at Shiprocket
                              </Badge>
                            )}
                          </TableCell>

                          <TableCell className="py-3.5">
                            <Link
                              href={`/orders/${shp.orderId}`}
                              className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1"
                            >
                              {shp.displayOrderId}
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          </TableCell>

                          <TableCell className="py-3.5">
                            <p className="text-xs font-bold text-slate-900">{shp.customerName}</p>
                            <p className="text-[10px] text-slate-400">{shp.customerEmail}</p>
                          </TableCell>

                          <TableCell className="py-3.5">
                            <p className="text-xs font-bold text-slate-900">{shp.courierName || 'Unassigned'}</p>
                            <p className="text-[10px] text-slate-500 font-mono">{shp.awbCode || shp.trackingNumber || 'No AWB Code'}</p>
                          </TableCell>

                          <TableCell className="py-3.5">
                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-bold ${colors.bg}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${colors.dot}`} />
                              {status}
                            </span>
                          </TableCell>

                          <TableCell className="py-3.5">
                            <Badge variant="outline" className="text-[9px] font-bold bg-slate-50/30 text-slate-600 border-slate-200">
                              {pickupLabel(shp.pickupStatus)}
                            </Badge>
                          </TableCell>

                          <TableCell className="py-3.5 text-xs text-slate-600 font-medium">
                            {shp.date}
                          </TableCell>

                          <TableCell className="py-3.5 text-right">
                            <Button
                              asChild
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs font-semibold border-slate-200/80 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              <Link href={`/shipments/${shp.id}`}>
                                View Details
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}

            {!isLoading && totalPages > 1 && (
              <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200/80 bg-white">
                <p className="text-xs font-semibold text-slate-500">
                  Showing return shipments {currentPage * limit - limit + 1} to {Math.min(currentPage * limit, totalCount)} of {totalCount}
                </p>
                <div className="flex items-center gap-1.5">
                  <Button
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage(prev => prev - 1)}
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs font-semibold border-slate-200/80 hover:bg-slate-100"
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" /> Previous
                  </Button>
                  <Button
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage(prev => prev + 1)}
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs font-semibold border-slate-200/80 hover:bg-slate-100"
                  >
                    Next <ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Create Return Shipment Modal */}
        <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
          <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto bg-white border border-slate-200 shadow-xl">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <RotateCcw className="h-5 w-5 text-indigo-600" />
                Create Return Shipment (Reverse Pickup)
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-5 py-2">
              <p className="text-[11px] font-medium text-slate-500 bg-slate-50 border border-slate-200 rounded-md p-2.5">
                The whole order is returned. Only delivered orders inside the {RETURN_WINDOW_DAYS}-day return window
                without another active return are listed. The courier picks up from the customer and brings the parcel
                to the warehouse. Assign the courier afterwards on the shipment page with &quot;Ship Now&quot;.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Order selection */}
                <div>
                  <label className="text-[10px] font-bold text-slate-500 capitalize tracking-wider mb-1.5 block">
                    Select Order <span className="text-red-500">*</span>
                  </label>
                  {loadingEligible ? (
                    <div className="h-10 px-3 flex items-center text-xs font-semibold text-indigo-600 bg-indigo-50/50 border border-indigo-200 rounded-md">
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-2" /> Loading orders...
                    </div>
                  ) : eligibleError ? (
                    <div className="min-h-10 px-3 py-2 flex items-center text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-md">
                      {(eligibleError as Error).message}
                    </div>
                  ) : eligibleOrders.length === 0 ? (
                    <div className="min-h-10 px-3 py-2 flex items-center text-xs font-bold text-amber-600 bg-amber-50 border border-amber-200 rounded-md">
                      No orders can be returned right now
                    </div>
                  ) : (
                    <Select
                      value={selectedOrderId}
                      onValueChange={handleSelectOrder}
                    >
                      <SelectTrigger className="w-full h-10 text-xs font-semibold text-slate-900 border-slate-200 bg-white shadow-sm">
                        <SelectValue placeholder="Choose an order..." />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-slate-200 shadow-lg max-h-60">
                        {eligibleOrders.map((ord) => (
                          <SelectItem key={ord.id} value={ord.id} className="text-xs font-medium">
                            {ord.displayId} - {ord.customerName} ({ord.city || 'N/A'}) · {ord.paymentMethod} · {timeLeftText(ord)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {/* Return Destination Warehouse */}
                <div>
                  <label className="text-[10px] font-bold text-slate-500 capitalize tracking-wider mb-1.5 block">
                    Return Destination Warehouse
                  </label>
                  {warehousesList.length === 0 ? (
                    <div className="h-10 px-3 flex items-center text-xs text-slate-400 bg-slate-50 border border-slate-200 rounded-md">
                      No warehouses defined
                    </div>
                  ) : (
                    <Select
                      value={selectedWarehouseId}
                      onValueChange={(val) => setValue("warehouseId", val)}
                    >
                      <SelectTrigger className="w-full h-10 text-xs font-semibold text-slate-900 border-slate-200 bg-white shadow-sm">
                        <SelectValue placeholder="Default warehouse" />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-slate-200 shadow-lg max-h-60">
                        {warehousesList.map((wh: any) => (
                          <SelectItem key={wh.id} value={String(wh.id)} className="text-xs font-medium">
                            {wh.name} ({wh.city})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>

              {/* Selected order summary + read-only serviceability check */}
              {selectedOrderObj && (
                <div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 text-[11px] font-semibold text-slate-600">
                  <p>
                    Delivered {new Date(selectedOrderObj.deliveredAt).toLocaleString()} · Return possible until{" "}
                    {new Date(selectedOrderObj.returnDeadline).toLocaleString()} ({timeLeftText(selectedOrderObj)}) ·{" "}
                    {selectedOrderObj.paymentMethod} · ₹{selectedOrderObj.grandTotal} · Forward shipment #SHP-{selectedOrderObj.forwardShipmentId}
                  </p>
                  {!customerPincode || !warehousePincode ? (
                    <p className="flex items-center gap-1 text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5" /> Pincode missing ({!customerPincode ? "customer address" : "warehouse"}), courier check skipped.
                    </p>
                  ) : loadingServiceability ? (
                    <p className="flex items-center gap-1 text-indigo-600">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking return couriers {customerPincode} → {warehousePincode}...
                    </p>
                  ) : serviceabilityError ? (
                    <p className="flex items-center gap-1 text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5" /> Courier check failed: {(serviceabilityError as Error).message}
                    </p>
                  ) : serviceableCount > 0 ? (
                    <p className="flex items-center gap-1 text-emerald-600">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {serviceableCount} courier(s) can pick up from {customerPincode} (customer) to {warehousePincode} (warehouse).
                    </p>
                  ) : (
                    <p className="flex items-center gap-1 text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5" /> No return courier found for {customerPincode} → {warehousePincode}.
                    </p>
                  )}
                </div>
              )}

              {/* Dimensions */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 capitalize tracking-wider block mb-2">
                  Return Package Metrics & Dimensions
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/55 p-3 rounded-lg border border-slate-200">
                  <div>
                    <label className="text-[9px] font-bold text-slate-400 capitalize mb-1 block">Weight (kg) <span className="text-red-500">*</span></label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      {...register("weight")}
                      placeholder="0.50"
                      className="h-8 text-xs border-slate-200 !text-black bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-slate-400 capitalize mb-1 block">Length (cm)</label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      {...register("length")}
                      placeholder="15"
                      className="h-8 text-xs border-slate-200 !text-black bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-slate-400 capitalize mb-1 block">Breadth (cm)</label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      {...register("breadth")}
                      placeholder="10"
                      className="h-8 text-xs border-slate-200 !text-black bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-slate-400 capitalize mb-1 block">Height (cm)</label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      {...register("height")}
                      placeholder="12"
                      className="h-8 text-xs border-slate-200 !text-black bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 capitalize tracking-wider mb-1.5 block">
                  Return Reason / Remarks
                </label>
                <textarea
                  {...register("remarks")}
                  placeholder="Reason for return or reverse pickup notes..."
                  className="w-full h-16 p-3 text-xs font-semibold text-slate-700 bg-slate-50/50 border border-slate-200 rounded-md outline-none resize-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 border-t border-slate-100 pt-4">
              <Button
                variant="outline"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-xs font-bold border-slate-200 text-slate-600 bg-white"
              >
                Cancel
              </Button>
              <Button
                disabled={!selectedOrderObj || createMutation.isPending}
                onClick={handleSubmit(onSubmitCreateReturn)}
                className="text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
              >
                {createMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" /> Creating at Shiprocket...
                  </>
                ) : (
                  "Create Return at Shiprocket"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SidebarInset>
    </SidebarProvider>
  )
}
