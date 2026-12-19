import React from "react"
import Link from "next/link"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ExternalLink } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton"
import { displayShipmentStatus } from "@/lib/orderRules"

interface ShipmentTableProps {
  shipments: any[]
  totalCount: number
  currentPage: number
  limit: number
  onPageChange: (page: number) => void
  isLoading: boolean
}

// Badge look for each real shipment_status value (looked up in any letter case).
function statusBadgeVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  switch (status.trim().toLowerCase()) {
    case "delivered":
      return "default"
    case "cancelled":
    case "failed":
    case "rto":
    case "lost":
    case "damaged":
      return "destructive"
    case "pending":
    case "ready to ship":
      return "outline"
    default:
      return "secondary"
  }
}

export function ShipmentTable({
  shipments,
  totalCount,
  currentPage,
  limit,
  onPageChange,
  isLoading,
}: ShipmentTableProps) {
  if (isLoading) {
    return <TableLoadingSkeleton rows={6} columns={6} />
  }

  if (!shipments || shipments.length === 0) {
    return (
      <EmptyState
        title="No shipments found"
        description="There are no shipment records matching your current filter settings."
      />
    )
  }

  const totalPages = Math.ceil(totalCount / limit) || 1

  return (
    <Card className="border h-full" >
      <CardContent className="p-0 h-full">
        <div className="overflow-x-auto h-full">
          <Table className="h-full relative">
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="text-xs font-semibold">AWB / Tracking</TableHead>
                <TableHead className="text-xs font-semibold">Order ID</TableHead>
                <TableHead className="text-xs font-semibold">Courier</TableHead>
                <TableHead className="text-xs font-semibold">Destination</TableHead>
                <TableHead className="text-xs font-semibold">Status</TableHead>
                <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="h-full relative">
              {shipments.map((shipment) => {
                const isReverse = shipment.shipmentType === "Reverse"
                // A return moves by its pickup status; the server keeps the shipment status in step with it.
                const status: string = displayShipmentStatus({
                  shipment_type: shipment.shipmentType,
                  shipment_status: shipment.shipmentStatus,
                  pickup_status: shipment.pickupStatus,
                })
                const badgeVariant = statusBadgeVariant(status)
                const customerPlace = shipment.destinationCity
                  ? `${shipment.destinationCity}${shipment.destinationPincode ? `, ${shipment.destinationPincode}` : ""}`
                  : "N/A"
                const warehousePlace = [shipment.warehouseName, shipment.warehouseCity, shipment.warehousePincode].filter(Boolean).join(", ") || "Warehouse"

                return (
                  <TableRow key={shipment.id} className="hover:bg-muted/30 text-xs">
                    <TableCell className="font-medium py-3">
                      <div>
                        <p className="font-semibold text-foreground">{shipment.awbCode || "Pending AWB"}</p>
                        <p className="text-[11px] text-muted-foreground">Type: {shipment.shipmentType || "Forward"}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Link href={`/orders/${shipment.orderId}`} className="hover:underline font-medium">
                        {shipment.displayOrderId || `#${shipment.orderId}`}
                      </Link>
                    </TableCell>
                    <TableCell>{shipment.courierName || "Shiprocket"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {isReverse ? (
                        <div>
                          <p>Pickup from: {customerPlace}</p>
                          <p>Deliver to: {warehousePlace}</p>
                        </div>
                      ) : (
                        customerPlace
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={badgeVariant} className="text-[10px]">
                        {status}
                      </Badge>
                      {isReverse && (
                        <p className="text-[10px] text-muted-foreground mt-0.5">Pickup: {shipment.pickupStatus || "Pending"}</p>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {/* Automatic tracking comes later with the Shiprocket webhook. */}
                        <Link href={`/shipments/${shipment.id}`}>
                          <Button variant="ghost" size="sm" className="h-7 text-xs">View</Button>
                        </Link>
                        {shipment.trackingUrl && (
                          <a href={shipment.trackingUrl} target="_blank" rel="noreferrer">
                            <Button variant="ghost" size="icon" className="h-7 w-7">
                              <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                            </Button>
                          </a>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t text-xs text-muted-foreground">
          <p>
            Page {currentPage} of {totalPages} ({totalCount} total shipments)
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => onPageChange(currentPage - 1)}
              className="h-7 text-xs"
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => onPageChange(currentPage + 1)}
              className="h-7 text-xs"
            >
              Next
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
