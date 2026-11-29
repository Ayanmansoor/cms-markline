"use client"

import { usePathname } from "next/navigation"
import { ChevronRight, type LucideIcon } from "lucide-react"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"

type NavItem = {
  title: string
  href: string
  icon?: LucideIcon
  isActive?: boolean
  items?: {
    title: string
    href: string
  }[]
}

type NavSection = {
  group: string
  items: NavItem[]
}

export function NavMain({ sections }: { sections: NavSection[] }) {
  const pathname = usePathname()

  const checkActive = (targetHref: string) => {
    if (!targetHref || targetHref === "#") return false
    if (targetHref.includes("?")) {
      const [path, search] = targetHref.split("?")
      const currentSearch = typeof window !== "undefined" ? window.location.search : ""
      if (pathname === path) {
        if (!currentSearch) {
          return search.includes("tab=collections") || search.includes("tab=banners")
        }
        return currentSearch.includes(search)
      }
      return false
    }
    return pathname === targetHref
  }

  const isItemActive = (item: NavItem) => {
    if (checkActive(item.href)) return true
    if (item.items) {
      return item.items.some((sub) => checkActive(sub.href))
    }
    return false
  }

  return (
    <div className="flex flex-col gap-4">
      {sections.map((section) => (
        <SidebarGroup key={section.group} className="p-0">
          <SidebarGroupLabel className="px-3 text-[10px] font-semibold uppercase tracking-wider text-neutral-400 h-6">
            {section.group}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {section.items.map((item) => {
                const active = isItemActive(item)
                return item.items ? (
                  <Collapsible
                    key={item.title}
                    defaultOpen={item.isActive || active}
                    className="group/collapsible"
                  >
                    <SidebarMenuItem>
                      <CollapsibleTrigger asChild>
                        <SidebarMenuButton
                          tooltip={item.title}
                          isActive={active}
                          className="text-neutral-600 hover:text-black hover:bg-neutral-100/70 data-[active=true]:bg-neutral-100 data-[active=true]:text-neutral-900 text-xs font-medium rounded-md h-8 transition-colors"
                        >
                          {item.icon && <item.icon className="size-4 shrink-0 text-neutral-500" />}
                          <span className="ml-2 font-medium">{item.title}</span>
                          <ChevronRight className="ml-auto size-3 text-neutral-400 transition-transform group-data-[state=open]/collapsible:rotate-90" />
                        </SidebarMenuButton>
                      </CollapsibleTrigger>

                      <CollapsibleContent>
                        <SidebarMenuSub className="ml-4 border-l border-neutral-100 pl-2 my-0.5 space-y-0.5">
                          {item.items.map((sub) => {
                            const isSubActive = checkActive(sub.href)
                            return (
                              <SidebarMenuSubItem key={sub.title}>
                                <SidebarMenuSubButton
                                  asChild
                                  isActive={isSubActive}
                                  className="text-neutral-500 hover:text-black hover:bg-neutral-100/70 data-[active=true]:bg-black data-[active=true]:text-white text-xs font-medium rounded-md h-7 transition-colors"
                                >
                                  <a href={sub.href}>
                                    <span>{sub.title}</span>
                                  </a>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            )
                          })}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </SidebarMenuItem>
                  </Collapsible>
                ) : (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      className="text-neutral-600 hover:text-black hover:bg-neutral-100/70 data-[active=true]:bg-black data-[active=true]:text-white text-xs font-medium rounded-md h-8 transition-colors"
                    >
                      <a href={item.href}>
                        {item.icon && <item.icon className="size-4 shrink-0 text-neutral-500 group-data-[active=true]:text-white" />}
                        <span className="ml-2">{item.title}</span>
                      </a>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </div>
  )
}
