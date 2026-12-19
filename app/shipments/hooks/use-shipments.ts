import { useState } from "react"
import { useQuery } from "@tanstack/react-query"

export function useShipments() {
  const [currentPage, setCurrentPage] = useState(1)
  const [limit] = useState(10)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [typeFilter, setTypeFilter] = useState("all")

  // Fetch Shipments
  const { data: shipmentsData, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["shipments", currentPage, statusFilter, typeFilter, searchQuery],
    queryFn: async () => {
      let url = `/api/shipments?page=${currentPage}&limit=${limit}`
      if (statusFilter !== "all") url += `&status=${encodeURIComponent(statusFilter)}`
      if (typeFilter !== "all") url += `&type=${encodeURIComponent(typeFilter)}`
      if (searchQuery.trim()) url += `&q=${encodeURIComponent(searchQuery)}`
      const res = await fetch(url)
      if (!res.ok) throw new Error("Failed to fetch shipments")
      return res.json()
    },
    staleTime: 5000,
  })

  // Tracking is not synced by hand here. Automatic tracking comes later with the Shiprocket webhook.

  return {
    currentPage,
    setCurrentPage,
    limit,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    typeFilter,
    setTypeFilter,
    shipmentsData,
    isLoading,
    isFetching,
    refetch,
  }
}
