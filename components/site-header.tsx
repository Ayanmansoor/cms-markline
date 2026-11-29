"use client"

import React from "react"
import { usePathname } from "next/navigation"
import {
  BellIcon,
  ShieldCheck,
  Mail,
  LogOut,
  ShoppingBag,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Search,
  Command,
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { useSession, signOut } from "next-auth/react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { SidebarTrigger } from "@/components/ui/sidebar"

interface BreadcrumbItemType {
  label: string
  href?: string
}

interface SiteHeaderProps {
  title?: string
  breadcrumbs?: BreadcrumbItemType[]
}

const defaultRouteConfigs: Record<string, { title: string; breadcrumbs: BreadcrumbItemType[] }> = {
  "/": { title: "Dashboard", breadcrumbs: [{ label: "Admin" }, { label: "Dashboard" }] },
  "/category": { title: "Collections", breadcrumbs: [{ label: "Catalog", href: "/category" }, { label: "Collections" }] },
  "/category/banner": { title: "Collection Banners", breadcrumbs: [{ label: "Catalog", href: "/category" }, { label: "Banners" }] },
  "/brands": { title: "Brand Directory", breadcrumbs: [{ label: "Catalog", href: "/category" }, { label: "Brands" }] },
  "/products": { title: "Products", breadcrumbs: [{ label: "Catalog", href: "/products" }, { label: "Products" }] },
  "/orders": { title: "Orders", breadcrumbs: [{ label: "Sales", href: "/orders" }, { label: "Orders" }] },
  "/shipments": { title: "Shipments", breadcrumbs: [{ label: "Sales", href: "/orders" }, { label: "Shipments" }] },
  "/return": { title: "Return Shipments", breadcrumbs: [{ label: "Sales", href: "/orders" }, { label: "Return Shipments" }] },
  "/customers": { title: "Customers", breadcrumbs: [{ label: "Directory" }, { label: "Customers" }] },
  "/discounts": { title: "Discounts", breadcrumbs: [{ label: "Promotions" }, { label: "Discounts" }] },
  "/coupon": { title: "Coupons", breadcrumbs: [{ label: "Promotions" }, { label: "Coupons" }] },
  "/blogs": { title: "Blogs", breadcrumbs: [{ label: "Content" }, { label: "Blogs" }] },
  "/helps": { title: "Help Center", breadcrumbs: [{ label: "Support" }, { label: "Helps" }] },
  "/banners": { title: "Banners & Media", breadcrumbs: [{ label: "Marketing" }, { label: "Banners" }] },
  "/marketing/notifications": { title: "Push Notifications", breadcrumbs: [{ label: "Marketing" }, { label: "Notifications" }] },
  "/marketing/broadcasting": { title: "Broadcasting", breadcrumbs: [{ label: "Marketing" }, { label: "Broadcasting" }] },
  "/settings": { title: "Settings", breadcrumbs: [{ label: "System" }, { label: "Settings" }] },
}

export function SiteHeader({ title, breadcrumbs }: SiteHeaderProps) {
  const pathname = usePathname()
  const { data: session } = useSession()
  const user = session?.user

  const userEmail = user?.email || "admin@markline.com"
  const userName = user?.name || userEmail.split("@")[0] || "Admin"
  const userInitials =
    userName
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase() || "AD"

  const routeConfig = defaultRouteConfigs[pathname]
  const displayTitle = title || routeConfig?.title || "Overview"
  const displayBreadcrumbs =
    breadcrumbs || routeConfig?.breadcrumbs || [{ label: "Admin" }, { label: displayTitle }]

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-neutral-100 px-6 bg-white">
      {/* Left side: Sidebar Toggle & Breadcrumb */}
      <div className="flex items-center gap-3">
        <SidebarTrigger className="h-8 w-8 text-neutral-500 hover:text-black hover:bg-neutral-100 rounded-md" />
        <div className="h-4 w-px bg-neutral-200" />
        <Breadcrumb>
          <BreadcrumbList className="text-xs font-medium text-neutral-400">
            {displayBreadcrumbs.map((b, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && <BreadcrumbSeparator className="[&>svg]:size-3 text-neutral-300" />}
                <BreadcrumbItem>
                  {b.href ? (
                    <BreadcrumbLink href={b.href} className="hover:text-neutral-900 transition-colors">
                      {b.label}
                    </BreadcrumbLink>
                  ) : (
                    <BreadcrumbPage className="font-semibold text-neutral-900">
                      {b.label}
                    </BreadcrumbPage>
                  )}
                </BreadcrumbItem>
              </React.Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      {/* Right side: Search, Notifications & Profile */}
      <div className="flex items-center gap-3">
        {/* Quick Search Trigger */}
        <div className="hidden sm:flex items-center gap-2 h-8 w-56 rounded-md border border-neutral-200/80 bg-neutral-50/60 px-2.5 text-xs text-neutral-400 hover:border-neutral-300 transition-colors cursor-pointer">
          <Search className="size-3.5 text-neutral-400" />
          <span className="flex-1 text-left text-neutral-400 text-xs">Search anything...</span>
          <kbd className="inline-flex items-center gap-0.5 rounded border border-neutral-200 bg-white px-1.5 py-0.5 text-[10px] font-mono text-neutral-500 shadow-2xs">
            <span>⌘</span>F
          </kbd>
        </div>

        {/* Notifications Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="h-8 w-8 rounded-md text-neutral-500 hover:text-black hover:bg-neutral-100 relative transition-colors flex items-center justify-center focus:outline-none cursor-pointer">
              <BellIcon className="size-4" />
              <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-blue-600"></span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-80 rounded-md p-1.5 shadow-lg border border-neutral-200/80 bg-white" align="end" sideOffset={8}>
            <DropdownMenuLabel className="font-semibold px-2 py-1.5 flex items-center justify-between text-xs text-neutral-900">
              <span>Notifications</span>
              <span className="text-[10px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded font-semibold">
                3 New
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-neutral-100" />
            
            <div className="flex flex-col gap-0.5 py-1">
              <DropdownMenuItem className="flex items-start gap-2.5 p-2 rounded-md hover:bg-neutral-50 cursor-pointer">
                <div className="size-7 rounded bg-emerald-50 flex items-center justify-center shrink-0 mt-0.5">
                  <ShoppingBag className="size-3.5 text-emerald-600" />
                </div>
                <div className="flex flex-col text-left">
                  <p className="text-xs font-semibold text-neutral-900">New Order #ORD-8492</p>
                  <p className="text-[11px] text-neutral-400">₹1,249.00 • 2 mins ago</p>
                </div>
              </DropdownMenuItem>

              <DropdownMenuItem className="flex items-start gap-2.5 p-2 rounded-md hover:bg-neutral-50 cursor-pointer">
                <div className="size-7 rounded bg-amber-50 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="size-3.5 text-amber-600" />
                </div>
                <div className="flex flex-col text-left">
                  <p className="text-xs font-semibold text-neutral-900">Low Stock Alert</p>
                  <p className="text-[11px] text-neutral-400">Premium T-Shirt (Size M) • 1 hr ago</p>
                </div>
              </DropdownMenuItem>
            </div>

            <DropdownMenuSeparator className="bg-neutral-100" />
            <DropdownMenuItem 
              asChild
              className="w-full text-center py-1.5 text-xs font-medium text-neutral-600 hover:text-black rounded-md hover:bg-neutral-50 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <a href="/marketing/notifications">
                <span>View all notifications</span>
                <ArrowRight className="size-3" />
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="h-4 w-px bg-neutral-200" />

        {/* User Profile Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 hover:opacity-90 focus:outline-none cursor-pointer rounded-md p-1 -mr-1">
              <Avatar className="size-7 border border-neutral-200 bg-neutral-100 rounded-full">
                <AvatarImage src={user?.image || ""} alt={userName} />
                <AvatarFallback className="bg-neutral-900 text-white font-semibold text-[10px]">
                  {userInitials}
                </AvatarFallback>
              </Avatar>
              <span className="hidden md:inline-block text-xs font-semibold text-neutral-900">
                {userName}
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56 rounded-md p-1.5 shadow-lg border border-neutral-200/80 bg-white" align="end" sideOffset={8}>
            <DropdownMenuLabel className="font-normal px-2 py-2">
              <div className="flex flex-col gap-0.5">
                <p className="text-xs font-semibold text-neutral-900 leading-none">{userName}</p>
                <p className="text-[11px] text-neutral-400 truncate">{userEmail}</p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-neutral-100" />
            <DropdownMenuGroup className="py-0.5">
              <DropdownMenuItem className="flex items-center gap-2 px-2 py-1.5 text-xs text-neutral-700 rounded-md hover:bg-neutral-50 cursor-pointer">
                <ShieldCheck className="size-3.5 text-neutral-500" />
                <span>Role: Administrator</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator className="bg-neutral-100" />
            <DropdownMenuItem 
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="flex items-center gap-2 px-2 py-1.5 text-xs font-medium text-red-600 rounded-md hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="size-3.5" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
