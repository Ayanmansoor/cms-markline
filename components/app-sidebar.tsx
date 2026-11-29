"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Tags,
  Users,
  Percent,
  Ticket,
  Megaphone,
  ShoppingCart,
  Truck,
  RotateCcw,
  FileText,
  LifeBuoy,
  Settings,
  Sparkles,
  Radio,
  Bell,
  Video,
  UserCheck,
} from "lucide-react"
import { NavMain } from "./NavManu/NavMain"

const mainNavItems = [
  {
    group: "General",
    items: [
      { title: "Dashboard", href: "/", icon: LayoutDashboard },
      { title: "Products", href: "/products", icon: Package },
      {
        title: "Categories",
        href: "#",
        icon: FolderTree,
        isActive: true,
        items: [
          { title: "All Collections", href: "/category" },
          // { title: "Collection Banners", href: "/category/banner" }, // Deprecated: Migrated to /banners
        ],
      },
      { title: "Brands", href: "/brands", icon: Tags },
    ],
  },
  {
    group: "Operations",
    items: [
      {
        title: "Orders",
        href: "#",
        icon: ShoppingCart,
        isActive: true,
        items: [
          { title: "All Orders", href: "/orders" },
          { title: "Shipments", href: "/shipments" },
          { title: "Returns", href: "/return" },
        ],
      },
      { title: "Customers", href: "/customers", icon: Users },
    ],
  },
  {
    group: "Marketing & Sales",
    items: [
      { title: "Discounts", href: "/discounts", icon: Percent },
      { title: "Coupons", href: "/coupon", icon: Ticket },
      {
        title: "Banners & Media",
        href: "#",
        icon: Video,
        isActive: true,
        items: [
          { title: "Banners", href: "/banners?tab=banners" },
          { title: "Videos", href: "/banners?tab=videos" },
        ],
      },
      {
        title: "Communications",
        href: "#",
        icon: Megaphone,
        isActive: true,
        items: [
          { title: "Push Notifications", href: "/marketing/notifications" },
          { title: "Customer Broadcasting", href: "/marketing/broadcasting" },
        ],
      },
    ],
  },
  {
    group: "Creator Management",
    items: [
      {
        title: "Creator Management",
        href: "#",
        icon: UserCheck,
        isActive: true,
        items: [
          { title: "Overview", href: "/creators/overview" },
          { title: "All Creators", href: "/creators" },
          { title: "Product Assignments", href: "/creators/assignments" },
          { title: "Referral Links", href: "/creators/referral-links" },
          { title: "Attributed Orders", href: "/creators/orders" },
          { title: "Commissions", href: "/creators/commissions" },
        ],
      },
    ],
  },
  {
    group: "Content & Help",
    items: [
      { title: "Blogs", href: "/blogs", icon: FileText },
      { title: "Support & Claims", href: "/helps", icon: LifeBuoy },
    ],
  },
]

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname()

  return (
    <Sidebar className="border-r border-neutral-100 bg-white" {...props}>
      {/* Brand Header */}
      <SidebarHeader className="h-14 px-5 border-b border-neutral-100 flex items-center justify-between">
        <a href="/" className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-md bg-black text-white shadow-2xs">
            <Sparkles className="size-3.5" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="font-bold text-sm tracking-tight text-neutral-900">Markline</span>
            <span className="text-[10px] text-neutral-400 font-medium">Enterprise Suite</span>
          </div>
        </a>
      </SidebarHeader>

      {/* Main Navigation */}
      <SidebarContent className="bg-white px-2 py-3">
        <NavMain sections={mainNavItems} />
      </SidebarContent>

      {/* Footer / System Settings */}
      <SidebarFooter className="p-3 border-t border-neutral-100 bg-white">
        <SidebarMenu className="gap-0.5">
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={pathname === "/settings"}
              asChild
              className="text-neutral-600 hover:text-black hover:bg-neutral-100/70 data-[active=true]:bg-black data-[active=true]:text-white data-[active=true]:font-medium text-xs rounded-md h-8 transition-colors"
            >
              <a href="/settings">
                <Settings className="size-4" />
                <span className="ml-2">Settings</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
