import React from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Package, TrendingUp, ArrowRight } from "lucide-react"

interface ProductItem {
  name: string
  units: number
  price: string
  pct: string
  img?: string
  imgUrl?: string
}

interface TopSellingProductsProps {
  products: ProductItem[]
  onReportClick?: () => void
}

export function TopSellingProducts({ products, onReportClick }: TopSellingProductsProps) {
  return (
    <Card className="md:col-span-3 rounded-md border border-neutral-200/80 bg-white shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between py-3.5 px-4 border-b border-neutral-100">
        <div className="flex items-center gap-2">
          <TrendingUp className="size-4 text-neutral-400" />
          <CardTitle className="text-xs font-semibold text-neutral-900 leading-none">
            Top Selling Products
          </CardTitle>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onReportClick}
          className="text-xs font-medium text-neutral-500 hover:text-black gap-1 h-7 px-2"
        >
          <span>Report</span>
          <ArrowRight className="size-3" />
        </Button>
      </CardHeader>
      <CardContent className="p-4">
        {products.length === 0 ? (
          <div className="py-8 text-center text-xs text-neutral-400">
            No top products recorded yet.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {products.slice(0, 5).map((product, i) => (
              <div key={i} className="flex items-center justify-between gap-3 p-1.5 rounded-md hover:bg-neutral-50/60 transition-colors">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="size-8 rounded bg-neutral-100 border border-neutral-200/80 shrink-0 overflow-hidden flex items-center justify-center">
                    {product.imgUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={product.imgUrl} alt={product.name} className="w-full h-full object-cover" />
                    ) : (
                      <Package className="size-4 text-neutral-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-neutral-900 truncate max-w-[140px]">
                      {product.name}
                    </p>
                    <p className="text-[11px] text-neutral-400">{product.units} sold</p>
                  </div>
                </div>
                <div className="text-right flex flex-col items-end shrink-0">
                  <span className="text-xs font-semibold text-neutral-900">{product.price}</span>
                  <div className="flex items-center gap-1.5 mt-1">
                    <div className="w-12 h-1 bg-neutral-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: product.pct }} />
                    </div>
                    <span className="text-[10px] font-medium text-neutral-400">{product.pct}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
