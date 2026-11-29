import React from "react"
import { requireAdminPage } from "@/lib/auth/require-admin"
import { fetchCreatorsList } from "@/lib/queries/creators"
import { CreatorsDirectoryClient } from "./components/creators-client"

export default async function CreatorsDirectoryPage() {
  const { supabase } = await requireAdminPage()
  const initialData = await fetchCreatorsList(supabase, {
    page: 1,
    limit: 10,
    search: "",
    status: "all",
    sortBy: "created_at",
    sortOrder: "desc",
  })

  return <CreatorsDirectoryClient initialData={initialData} />
}
