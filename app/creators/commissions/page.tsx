import React from "react"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Wallet } from "lucide-react"
import { requireAdminPage } from "@/lib/auth/require-admin"
import { fetchCreatorCommissions } from "@/lib/queries/creators"
import { CommissionsPanel } from "../components/commissions-panel"

export default async function CreatorCommissionsPage() {
  const { supabase } = await requireAdminPage()
  const initialData = await fetchCreatorCommissions(supabase, { status: "all", search: "" })

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-white flex flex-col h-screen overflow-hidden">
        <SiteHeader />
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-background">
          <div className="pb-4 border-b">
            <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Wallet className="w-5 h-5 text-primary" />
              Creator Commissions & Payouts
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Review eligibility (Prepaid 7-day / COD remittance), approve commissions, and mark payouts.
            </p>
          </div>
          <CommissionsPanel initialData={initialData} />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
