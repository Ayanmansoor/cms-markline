import React from "react"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Package } from "lucide-react"
import { requireAdminPage } from "@/lib/auth/require-admin"
import { fetchCreatorAssignments } from "@/lib/queries/creators"
import { AssignmentsPanel } from "../components/assignments-panel"

export default async function CreatorAssignmentsPage() {
  const { supabase } = await requireAdminPage()
  const initialData = await fetchCreatorAssignments(supabase, { status: "all", search: "" })

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-white flex flex-col h-screen overflow-hidden">
        <SiteHeader />
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-background">
          <div className="pb-4 border-b">
            <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Package className="w-5 h-5 text-primary" />
              Creator Product Assignments
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Assign products to creators and track manual dispatch & receipt statuses.
            </p>
          </div>
          <AssignmentsPanel initialData={initialData} />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
