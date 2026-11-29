import React from "react"
import { notFound } from "next/navigation"
import { requireAdminPage } from "@/lib/auth/require-admin"
import { fetchCreatorDetail } from "@/lib/queries/creators"
import { CreatorDetailClient } from "./creator-detail-client"

export default async function CreatorDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const { supabase } = await requireAdminPage()
  const initialData = await fetchCreatorDetail(supabase, id)

  if (!initialData) {
    notFound()
  }

  return <CreatorDetailClient id={id} initialData={initialData} />
}
