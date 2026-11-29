"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Combobox } from "@/components/ui/combobox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { EmptyState } from "@/components/shared/empty-state"
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton"
import {
  Users,
  Plus,
  RefreshCw,
  Search,
  Eye,
  Pencil,
  MoreHorizontal,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { creatorService } from "@/services/creator.service"
import { CreatorStatusBadge, formatINR } from "./creator-badges"
import { CreatorFormDialog } from "./creator-form-dialog"

export function CreatorsDirectoryClient({ initialData }: { initialData?: any }) {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const limit = 10
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [sortBy, setSortBy] = useState("created_at")
  const [sortOrder, setSortOrder] = useState("desc")

  const [formOpen, setFormOpen] = useState(false)
  const [editingCreator, setEditingCreator] = useState<any | null>(null)

  const isDefaultQuery =
    page === 1 && search === "" && statusFilter === "all" && sortBy === "created_at" && sortOrder === "desc"

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["creators", page, limit, search, statusFilter, sortBy, sortOrder],
    queryFn: () =>
      creatorService.getCreators({ page, limit, search, status: statusFilter, sortBy, sortOrder }),
    initialData: isDefaultQuery ? initialData : undefined,
  })

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string
      status: "pending" | "approved" | "rejected" | "suspended"
    }) => creatorService.toggleCreatorStatus(id, status),
    onSuccess: (_, { status }) => {
      toast.success(`Creator marked as ${status}`)
      queryClient.invalidateQueries({ queryKey: ["creators"] })
      queryClient.invalidateQueries({ queryKey: ["creator-overview"] })
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update status"),
  })

  const creators = data?.creators || []
  const totalCount = data?.totalCount || 0
  const totalPages = Math.max(1, Math.ceil(totalCount / limit))

  return (
    <SidebarProvider>
      <AppSidebar variant="inset" />
      <SidebarInset className="bg-white flex flex-col h-screen overflow-hidden">
        <SiteHeader />
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-background">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                Creators Directory
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Onboard creators, manage profiles, assign products, and track attributed revenue.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                disabled={isFetching}
                className="h-8 text-xs font-medium"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setEditingCreator(null)
                  setFormOpen(true)
                }}
                className="h-8 text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Add Creator
              </Button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search name, email, phone, Instagram..."
                className="pl-8 h-8 text-xs bg-white"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Combobox
                searchable={false}
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v)
                  setPage(1)
                }}
                className="w-[140px] h-8"
                options={[
                  { value: "all", label: "All Statuses" },
                  { value: "approved", label: "Approved" },
                  { value: "pending", label: "Pending" },
                  { value: "suspended", label: "Suspended" },
                  { value: "rejected", label: "Rejected" },
                ]}
              />

              <Combobox
                searchable={false}
                value={`${sortBy}:${sortOrder}`}
                onValueChange={(v) => {
                  const [col, dir] = v.split(":")
                  setSortBy(col)
                  setSortOrder(dir)
                }}
                className="w-[160px] h-8"
                options={[
                  { value: "created_at:desc", label: "Newest First" },
                  { value: "created_at:asc", label: "Oldest First" },
                  { value: "full_name:asc", label: "Name (A-Z)" },
                  { value: "full_name:desc", label: "Name (Z-A)" },
                ]}
              />
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 font-medium">
              Failed to load creators: {(error as Error).message}
            </div>
          )}

          {isLoading ? (
            <TableLoadingSkeleton rows={6} columns={8} />
          ) : creators.length === 0 ? (
            <EmptyState
              title="No creators found"
              description="Try clearing your search/filters or add a new creator."
              actionLabel="Add Creator"
              onAction={() => {
                setEditingCreator(null)
                setFormOpen(true)
              }}
            />
          ) : (
            <>
              <Card className="hidden md:block bg-white border rounded-xl shadow-2xs overflow-hidden">
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader className="bg-slate-50">
                        <TableRow>
                          <TableHead className="text-xs font-semibold">Creator</TableHead>
                          <TableHead className="text-xs font-semibold">Email</TableHead>
                          <TableHead className="text-xs font-semibold">Phone</TableHead>
                          <TableHead className="text-xs font-semibold">Instagram</TableHead>
                          <TableHead className="text-xs font-semibold">Status</TableHead>
                          <TableHead className="text-xs font-semibold text-right">Assigned</TableHead>
                          <TableHead className="text-xs font-semibold text-right">Links</TableHead>
                          <TableHead className="text-xs font-semibold text-right">Orders</TableHead>
                          <TableHead className="text-xs font-semibold text-right">Revenue</TableHead>
                          <TableHead className="text-xs font-semibold">Created</TableHead>
                          <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {creators.map((c: any) => (
                          <TableRow key={c.id} className="text-xs hover:bg-muted/30">
                            <TableCell className="font-medium py-3">
                              <Link
                                href={`/creators/${c.id}`}
                                className="flex items-center gap-2.5 hover:underline"
                              >
                                {c.profile_image ? (
                                  <img
                                    src={c.profile_image}
                                    alt={c.full_name}
                                    className="w-8 h-8 rounded-full object-cover border shrink-0"
                                  />
                                ) : (
                                  <div className="w-8 h-8 rounded-full bg-neutral-900 text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                                    {(c.full_name || "C").charAt(0).toUpperCase()}
                                  </div>
                                )}
                                <span className="font-semibold text-foreground">{c.full_name}</span>
                              </Link>
                            </TableCell>
                            <TableCell className="text-muted-foreground">{c.email || "—"}</TableCell>
                            <TableCell className="text-muted-foreground">{c.phone || "—"}</TableCell>
                            <TableCell>
                              {c.instagram_url ? (
                                <a
                                  href={c.instagram_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                                >
                                  Profile <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <CreatorStatusBadge status={c.status} />
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {c.assignedProductsCount || 0}
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {c.referralLinksCount || 0}
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {c.attributedOrdersCount || 0}
                            </TableCell>
                            <TableCell className="text-right font-semibold">
                              {formatINR(c.generatedRevenue)}
                            </TableCell>
                            <TableCell className="text-muted-foreground whitespace-nowrap">
                              {c.created_at ? new Date(c.created_at).toLocaleDateString() : "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-7 w-7">
                                    <MoreHorizontal className="w-4 h-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="text-xs w-40">
                                  <DropdownMenuItem asChild>
                                    <Link href={`/creators/${c.id}`} className="flex items-center gap-2">
                                      <Eye className="w-3.5 h-3.5" /> View Details
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setEditingCreator(c)
                                      setFormOpen(true)
                                    }}
                                    className="flex items-center gap-2"
                                  >
                                    <Pencil className="w-3.5 h-3.5" /> Edit Profile
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() =>
                                      statusMutation.mutate({
                                        id: c.id,
                                        status: c.status === "approved" ? "suspended" : "approved",
                                      })
                                    }
                                  >
                                    {c.status === "approved" ? "Suspend Creator" : "Approve Creator"}
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>

              <div className="md:hidden space-y-3">
                {creators.map((c: any) => (
                  <Card key={c.id} className="bg-white border">
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <Link href={`/creators/${c.id}`} className="font-semibold text-sm hover:underline">
                          {c.full_name}
                        </Link>
                        <CreatorStatusBadge status={c.status} />
                      </div>
                      <div className="text-xs text-muted-foreground space-y-1">
                        <p>Email: {c.email || "—"}</p>
                        <p>Phone: {c.phone || "—"}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t">
                        <div>Orders: <span className="font-semibold">{c.attributedOrdersCount || 0}</span></div>
                        <div>Revenue: <span className="font-semibold">{formatINR(c.generatedRevenue)}</span></div>
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => {
                            setEditingCreator(c)
                            setFormOpen(true)
                          }}
                        >
                          Edit
                        </Button>
                        <Link href={`/creators/${c.id}`}>
                          <Button size="sm" className="h-7 text-xs">
                            Manage
                          </Button>
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
                <span>
                  Showing page {page} of {totalPages} ({totalCount} creators)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-7 px-2 text-xs"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-7 px-2 text-xs"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </>
          )}

          <CreatorFormDialog
            open={formOpen}
            onOpenChange={setFormOpen}
            creator={editingCreator}
          />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}

