import React from "react"
import Link from "next/link"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Pencil, TrashIcon, ChevronDown, Check, Loader2 } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { EmptyState } from "@/components/shared/empty-state"
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton"
import { parseImageUrl, cn } from "@/lib/utils"

interface BrandTableProps {
  brands: any[]
  totalCount: number
  currentPage: number
  limit: number
  onPageChange: (page: number) => void
  isLoading: boolean
  onDelete: (id: string, name: string) => void
  onStatusChange?: (id: string | number, isActive: boolean) => void
  updatingBrandId?: string | number | null
}

export function BrandTable({
  brands,
  totalCount,
  currentPage,
  limit,
  onPageChange,
  isLoading,
  onDelete,
  onStatusChange,
  updatingBrandId,
}: BrandTableProps) {
  if (isLoading) {
    return <TableLoadingSkeleton rows={6} columns={6} />
  }

  if (!brands || brands.length === 0) {
    return (
      <EmptyState
        title="No brands found"
        description="Try clearing filters or adding a new brand to the directory."
      />
    )
  }

  const totalPages = Math.ceil(totalCount / limit) || 1

  return (
    <Card className="bg-white border border-slate-200/80 rounded-xl shadow-xs overflow-hidden">
      <CardContent className="p-0">
        <div className="overflow-auto max-h-[calc(100vh-280px)] min-h-[350px] relative">
          <Table>
            <TableHeader className="bg-slate-50">
              <TableRow className="border-b border-slate-200/80">
                <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-semibold text-slate-600 border-b border-slate-200/80 shadow-2xs">Brand</TableHead>
                <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-semibold text-slate-600 border-b border-slate-200/80 shadow-2xs">Est.</TableHead>
                <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-semibold text-slate-600 border-b border-slate-200/80 shadow-2xs">Segment</TableHead>
                <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-semibold text-slate-600 border-b border-slate-200/80 shadow-2xs">Products</TableHead>
                <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-semibold text-slate-600 border-b border-slate-200/80 shadow-2xs">Discount</TableHead>
                <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-semibold text-slate-600 border-b border-slate-200/80 shadow-2xs">Status</TableHead>
                <TableHead className="sticky top-0 z-20 bg-slate-50 h-11 text-xs font-semibold text-slate-600 text-right pr-6 border-b border-slate-200/80 shadow-2xs">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {brands.map((brand) => {
                const imgUrl = parseImageUrl(
                  brand.image_url ||
                  brand.image ||
                  brand.logo ||
                  brand.logo_url ||
                  brand.image_urls ||
                  brand.banner_image ||
                  brand.banner_url ||
                  brand.image_path ||
                  brand.thumbnail
                )
                const estYear = brand.since_year ? new Date(brand.since_year).getFullYear() : "N/A"
                const isBrandActive = brand.isActive ?? brand.is_active ?? false
                const isUpdating = updatingBrandId !== null && updatingBrandId !== undefined && updatingBrandId?.toString() === brand.id?.toString()
                const discountName = brand.discounts?.name
                  ? `${brand.discounts.name} (${brand.discounts.discount_persent}%)`
                  : "No Discount"

                return (
                  <TableRow key={brand.id} className="hover:bg-muted/30 text-xs">
                    <TableCell className="font-medium py-3">
                      <div className="flex items-center gap-3">
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={brand.name}
                            className="w-9 h-9 rounded-md object-cover border bg-slate-50 flex-shrink-0"
                            onError={(e) => {
                              // Fallback to placeholder box if image load fails
                              const target = e.currentTarget
                              target.style.display = 'none'
                              if (target.nextElementSibling) {
                                (target.nextElementSibling as HTMLElement).style.display = 'flex'
                              }
                            }}
                          />
                        ) : null}
                        <div
                          className={`w-9 h-9 rounded-md bg-muted flex items-center justify-center text-[10px] text-muted-foreground font-semibold border flex-shrink-0 ${
                            imgUrl ? "hidden" : "flex"
                          }`}
                        >
                          Brand
                        </div>
                        <div>
                          <p className="font-semibold text-foreground capitalize">{brand.name}</p>
                          <p className="text-[11px] text-muted-foreground line-clamp-1">
                            {brand.description?.slice(0, 50) || "No description"}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{estYear}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {brand.gender || "Unisex"}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium">{brand.productsCount || 0}</TableCell>
                    <TableCell className="text-primary font-medium">{discountName}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild disabled={isUpdating}>
                          <button
                            type="button"
                            className={cn(
                              "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-all cursor-pointer select-none",
                              isBrandActive
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100"
                                : "bg-red-50 text-red-700 border-red-200/80 hover:bg-red-100",
                              isUpdating && "opacity-70 cursor-wait"
                            )}
                          >
                            {isUpdating ? (
                              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                            ) : (
                              <span
                                className={cn(
                                  "w-1.5 h-1.5 rounded-full shrink-0",
                                  isBrandActive ? "bg-emerald-500" : "bg-red-500"
                                )}
                              />
                            )}
                            <span>{isBrandActive ? "Active" : "Inactive"}</span>
                            <ChevronDown className="w-3 h-3 opacity-60 ml-0.5 shrink-0" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-32 p-1 text-xs">
                          <DropdownMenuItem
                            onClick={() => onStatusChange?.(brand.id, true)}
                            className="flex items-center justify-between cursor-pointer py-1.5 px-2 text-xs"
                          >
                            <span className="flex items-center gap-2 font-medium text-emerald-700">
                              <span className="w-2 h-2 rounded-full bg-emerald-500" />
                              Active
                            </span>
                            {isBrandActive && <Check className="w-3.5 h-3.5 text-emerald-600 ml-auto" />}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onStatusChange?.(brand.id, false)}
                            className="flex items-center justify-between cursor-pointer py-1.5 px-2 text-xs"
                          >
                            <span className="flex items-center gap-2 font-medium text-red-700">
                              <span className="w-2 h-2 rounded-full bg-red-500" />
                              Inactive
                            </span>
                            {!isBrandActive && <Check className="w-3.5 h-3.5 text-red-600 ml-auto" />}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link href={`/brands/${brand.id}`}>
                          <Button variant="ghost" size="icon" className="h-7 w-7">
                            <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                          </Button>
                        </Link>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 hover:text-destructive"
                          onClick={() => onDelete(brand.id, brand.name)}
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
      </CardContent>
    </Card>
  )
}
