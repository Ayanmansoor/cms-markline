"use client"

import React from "react"
import { Card, CardContent } from "@/components/ui/card"
import { MapPin } from "lucide-react"

interface DeliveryCoordinatesCardProps {
  shp: any
}

export function DeliveryCoordinatesCard({ shp }: DeliveryCoordinatesCardProps) {
  // A return goes the other way: picked up from the customer, delivered to our warehouse.
  if (shp.shipmentType === "Reverse") {
    const wh = shp.warehouse
    const whAddress = String(wh?.address || "").replace(/^,\s*|,\s*$/g, "").trim()
    const whPlace = wh ? [wh.city, wh.state].filter(Boolean).join(", ") + (wh.pincode ? ` - ${wh.pincode}` : "") : ""
    return (
      <Card className="border-slate-200 bg-white shadow-sm rounded-2xl">
        <CardContent className="p-6">
          <h3 className="text-xs font-bold text-slate-400 tracking-wider mb-4">
            Return Route
          </h3>
          <div className="space-y-3.5 text-xs font-semibold">
            <div>
              <p className="text-[10px] font-bold text-slate-400 tracking-wider mb-1">Customer</p>
              <p className="text-slate-900 font-extrabold">{shp.customerName}</p>
              <p className="text-slate-500 font-medium">{shp.customerEmail}</p>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="text-[10px] font-bold text-slate-400 tracking-wider mb-1.5 flex items-center gap-1">
                <MapPin className="h-3 w-3 text-slate-400" /> Pickup from (customer)
              </p>
              <p className="text-slate-800 text-xs font-bold leading-normal">{shp.shippingAddress}</p>
              <p className="text-slate-500 font-medium mt-1">Phone: {shp.recipientPhone}</p>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="text-[10px] font-bold text-slate-400 tracking-wider mb-1.5 flex items-center gap-1">
                <MapPin className="h-3 w-3 text-slate-400" /> Deliver to (warehouse)
              </p>
              {wh ? (
                <>
                  <p className="text-slate-900 font-extrabold">{wh.name}</p>
                  {whAddress && <p className="text-slate-800 text-xs font-bold leading-normal">{whAddress}</p>}
                  {whPlace && <p className="text-slate-500 font-medium mt-1">{whPlace}</p>}
                </>
              ) : (
                <p className="text-slate-500 font-medium">No warehouse found</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-slate-200 bg-white shadow-sm rounded-2xl">
      <CardContent className="p-6">
        <h3 className="text-xs font-bold text-slate-400 tracking-wider mb-4">
          Delivery Coordinates
        </h3>
        <div className="space-y-3.5 text-xs font-semibold">
          <div>
            <p className="text-[10px] font-bold text-slate-400 tracking-wider mb-1">Customer</p>
            <p className="text-slate-900 font-extrabold">{shp.customerName}</p>
            <p className="text-slate-500 font-medium">{shp.customerEmail}</p>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <p className="text-[10px] font-bold text-slate-400 tracking-wider mb-1.5 flex items-center gap-1">
              <MapPin className="h-3 w-3 text-slate-400" /> Shipping Destination
            </p>
            <p className="text-slate-800 text-xs font-bold leading-normal">{shp.shippingAddress}</p>
            <p className="text-slate-500 font-medium mt-1">Phone: {shp.recipientPhone}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
