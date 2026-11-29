"use client"

import React, { useEffect } from "react"
import { useRouter } from "next/navigation"

/**
 * DEPRECATED: Collection banners have been migrated to the unified /banners route.
 * Automatically redirecting users to /banners?tab=banners.
 */
export default function CategoryBannerPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace("/banners?tab=banners")
  }, [router])

  return (
    <div className="flex items-center justify-center min-h-screen bg-white text-slate-500 font-semibold text-xs">
      Redirecting to unified Banners & Media...
    </div>
  )
}

/*
// --- PREVIOUS COLLECTION BANNER IMPLEMENTATION (COMMENTED OUT) ---
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { BannersTab } from "../components/banners-tab"
import { CategoryBannerHeader } from "../components/category-banner-header"
import { useQueryClient } from "@tanstack/react-query"

function CategoryBannerPageContent() {
  const queryClient = useQueryClient()
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isFetching, setIsFetching] = useState(false)

  const handleRefresh = async () => {
    setIsFetching(true)
    await queryClient.refetchQueries({ queryKey: ["collection-banners"] })
    setIsFetching(false)
  }

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-white flex flex-col h-screen overflow-hidden">
        <SiteHeader />
        <div className="flex-1 overflow-y-auto p-7 space-y-1">
          <CategoryBannerHeader
            onRefresh={handleRefresh}
            onAddOpen={() => setIsAddOpen(true)}
            isFetching={isFetching}
          />
          <BannersTab
            externalAddOpen={isAddOpen}
            onExternalAddClose={() => setIsAddOpen(false)}
          />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
*/

