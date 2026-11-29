"use client"

import * as React from "react"
import { Check, ChevronsUpDown, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

export interface ComboboxOption {
  value: string
  label: string
  subLabel?: string
  keywords?: string
}

interface ComboboxProps {
  options: ComboboxOption[]
  value?: string
  onValueChange: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  disabled?: boolean
  searchable?: boolean
  className?: string
}

export function Combobox({
  options,
  value,
  onValueChange,
  placeholder = "Select option...",
  searchPlaceholder = "Search...",
  emptyText = "No results found.",
  disabled = false,
  searchable = true,
  className,
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")

  const selected = options.find((opt) => opt.value === value)

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((opt) => {
      const hay = `${opt.label} ${opt.subLabel || ""} ${opt.keywords || ""}`.toLowerCase()
      return hay.includes(q)
    })
  }, [options, query])

  React.useEffect(() => {
    if (!open) setQuery("")
  }, [open])

  return (
    <Popover open={open} onOpenChange={setOpen} modal={true}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "w-full min-w-0 max-w-full justify-between font-normal h-9 px-3 text-xs bg-white border-input hover:bg-slate-50/80 overflow-hidden",
            !selected && "text-muted-foreground",
            className
          )}
        >
          <span className="truncate flex-1 min-w-0 text-left">
            {selected ? selected.label : placeholder}
          </span>
          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[200px] p-0 overflow-hidden bg-white border border-slate-200 rounded-lg shadow-lg"
      >
        {searchable && (
          <div className="flex items-center border-b border-slate-100 px-2.5 py-1.5">
            <Search className="mr-2 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="flex h-7 w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
            />
          </div>
        )}
        <div className="max-h-60 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground">{emptyText}</div>
          ) : (
            filtered.map((opt) => {
              const isSelected = opt.value === value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onValueChange(opt.value)
                    setOpen(false)
                  }}
                  className={cn(
                    "relative flex w-full cursor-pointer select-none items-center justify-between rounded-md px-2 py-1.5 text-xs text-left outline-none transition-colors hover:bg-slate-100",
                    isSelected && "bg-slate-100/80 font-semibold"
                  )}
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate text-foreground">{opt.label}</div>
                    {opt.subLabel && (
                      <div className="truncate text-[10px] text-muted-foreground">
                        {opt.subLabel}
                      </div>
                    )}
                  </div>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                </button>
              )
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

