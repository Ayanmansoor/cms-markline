import React from "react"
import { notFound } from "next/navigation"
import { requireAdminPage } from "@/lib/auth/require-admin"
import { fetchReferralLinkDetail } from "@/lib/queries/creators"
import { ReferralLinkDetailClient } from "./referral-link-detail-client"

export default async function ReferralLinkDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const { supabase } = await requireAdminPage()
  const initialData = await fetchReferralLinkDetail(supabase, id)

  if (!initialData) {
    notFound()
  }

  return <ReferralLinkDetailClient initialData={initialData} />
}

