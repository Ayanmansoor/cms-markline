import React from "react"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton"

export default function CreatorsLoading() {
  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-white flex flex-col h-screen overflow-hidden">
        <SiteHeader />
        <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-background">
          <TableLoadingSkeleton rows={6} columns={6} />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}

