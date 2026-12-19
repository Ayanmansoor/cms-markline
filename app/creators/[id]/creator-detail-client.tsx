"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Skeleton } from "@/components/ui/skeleton"
import { ArrowLeft, Pencil, ExternalLink, Mail, Phone } from "lucide-react"
import { creatorService } from "@/services/creator.service"
import { CreatorStatusBadge, formatINR } from "../components/creator-badges"
import { CreatorFormDialog } from "../components/creator-form-dialog"
import { AssignmentsPanel } from "../components/assignments-panel"
import { ReferralLinksPanel } from "../components/referral-links-panel"
import { AttributedOrdersPanel } from "../components/attributed-orders-panel"
import { CommissionsPanel } from "../components/commissions-panel"
import { PayoutDetailsCard } from "../components/payout-details-card"

export function CreatorDetailClient({
  id,
  initialData,
}: {
  id: string
  initialData?: any
}) {
  const [editOpen, setEditOpen] = useState(false)

  const { data, isLoading, error } = useQuery({
    queryKey: ["creator", id],
    queryFn: () => creatorService.getCreatorById(id),
    initialData,
    enabled: Boolean(id),
  })

  const creator = data?.creator
  const stats = data?.stats || {}

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-white flex flex-col h-screen overflow-hidden">
        <SiteHeader />
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 bg-background">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b">
            <div className="flex items-center gap-3">
              <Link href="/creators">
                <Button variant="outline" size="icon" className="h-8 w-8">
                  <ArrowLeft className="w-4 h-4" />
                </Button>
              </Link>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-xl font-bold tracking-tight text-foreground">
                    {isLoading ? "Loading creator..." : creator?.full_name || "Creator"}
                  </h1>
                  {creator && <CreatorStatusBadge status={creator.status} />}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Manage assigned products, referral links, attributed orders, and commissions.
                </p>
              </div>
            </div>

            {creator && (
              <Button size="sm" variant="outline" onClick={() => setEditOpen(true)} className="h-8 text-xs">
                <Pencil className="w-3.5 h-3.5 mr-1.5" />
                Edit Creator
              </Button>
            )}
          </div>

          {error && (
            <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700">
              Failed to load creator: {(error as Error).message}
            </div>
          )}

          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-96" />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 w-full" />
                ))}
              </div>
            </div>
          ) : creator ? (
            <Tabs defaultValue="overview" className="space-y-4">
              <TabsList className="bg-white border h-9 p-1">
                <TabsTrigger value="overview" className="text-xs">Overview</TabsTrigger>
                <TabsTrigger value="products" className="text-xs">Products</TabsTrigger>
                <TabsTrigger value="referral-links" className="text-xs">Referral Links</TabsTrigger>
                <TabsTrigger value="orders" className="text-xs">Orders</TabsTrigger>
                <TabsTrigger value="commissions" className="text-xs">Commissions</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { label: "Assigned Products", value: stats.totalAssignedProducts ?? 0 },
                    { label: "Referral Links", value: stats.totalReferralLinks ?? 0 },
                    { label: "Total Clicks", value: stats.totalClicks ?? 0 },
                    { label: "Attributed Orders", value: stats.attributedOrders ?? 0 },
                    { label: "Generated Revenue", value: formatINR(stats.generatedRevenue) },
                    { label: "Pending Commission", value: formatINR(stats.pendingCommission) },
                    { label: "Approved Commission", value: formatINR(stats.approvedCommission) },
                    { label: "Paid Commission", value: formatINR(stats.paidCommission) },
                  ].map((k) => (
                    <Card key={k.label} className="bg-white border shadow-2xs">
                      <CardContent className="p-4">
                        <span className="text-[11px] font-medium text-muted-foreground">{k.label}</span>
                        <div className="text-lg font-bold mt-1">{k.value}</div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                <Card className="bg-white border shadow-2xs">
                  <CardHeader className="pb-3 border-b">
                    <CardTitle className="text-sm font-semibold">Creator Information</CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Mail className="w-3.5 h-3.5" />
                        <span>{creator.email || "No email provided"}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Phone className="w-3.5 h-3.5" />
                        <span>{creator.phone || "No phone provided"}</span>
                      </div>
                      {creator.instagram_url && (
                        <div>
                          <a
                            href={creator.instagram_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                          >
                            Instagram Profile <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                      {creator.youtube_url && (
                        <div>
                          <a
                            href={creator.youtube_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                          >
                            YouTube Channel <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <span className="font-semibold text-foreground block">Admin Notes</span>
                      <p className="text-muted-foreground whitespace-pre-wrap">
                        {creator.admin_notes || "No internal notes added."}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <PayoutDetailsCard creatorId={id} onEdit={() => setEditOpen(true)} />
              </TabsContent>

              <TabsContent value="products">
                <AssignmentsPanel creatorId={id} />
              </TabsContent>

              <TabsContent value="referral-links">
                <ReferralLinksPanel creatorId={id} />
              </TabsContent>

              <TabsContent value="orders">
                <AttributedOrdersPanel creatorId={id} />
              </TabsContent>

              <TabsContent value="commissions">
                <CommissionsPanel creatorId={id} />
              </TabsContent>
            </Tabs>
          ) : null}

          <CreatorFormDialog open={editOpen} onOpenChange={setEditOpen} creator={creator} />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}

