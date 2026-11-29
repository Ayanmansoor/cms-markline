import React from "react"
import { requireAdminPage } from "@/lib/auth/require-admin"
import { fetchCreatorOverview } from "@/lib/queries/creators"
import { CreatorOverviewClient } from "./overview-client"

export default async function CreatorOverviewPage() {
  const { supabase } = await requireAdminPage()
  const initialData = await fetchCreatorOverview(supabase, { range: "30d" })

  return <CreatorOverviewClient initialData={initialData} />
}
