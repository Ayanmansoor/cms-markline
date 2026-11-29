import React from "react"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { ShoppingBag } from "lucide-react"
import { requireAdminPage } from "@/lib/auth/require-admin"
import { fetchCreatorAttributedOrders } from "@/lib/queries/creators"
import { AttributedOrdersPanel } from "../components/attributed-orders-panel"

export default async function CreatorAttributedOrdersPage() {
  const { supabase } = await requireAdminPage()
  const initialData = await fetchCreatorAttributedOrders(supabase, {})

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-white flex flex-col h-screen overflow-hidden">
        <SiteHeader />
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-background">
          <div className="pb-4 border-b">
            <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-primary" />
              Creator Attributed Orders
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Track orders attributed via 30-day last-click referral links and inspect order statuses.
            </p>
          </div>
          <AttributedOrdersPanel initialData={initialData} />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
