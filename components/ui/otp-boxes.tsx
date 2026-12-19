'use client'

import * as React from "react"

import { cn } from "@/lib/utils"

interface OtpBoxesProps {
  /** Number of digits (one box each). */
  length: number
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  autoFocus?: boolean
  /** Shown to screen readers for the whole group. */
  label?: string
  invalid?: boolean
}

/**
 * One box per digit. Typing moves to the next box, Backspace goes back,
 * arrow keys move, and pasting (or the phone's "one-time code" suggestion)
 * fills all boxes at once. Only digits are accepted.
 */
export function OtpBoxes({ length, value, onChange, disabled, autoFocus, label = "One-time code", invalid }: OtpBoxesProps) {
  const refs = React.useRef<Array<HTMLInputElement | null>>([])
  const digits = Array.from({ length }, (_, i) => value[i] ?? "")

  React.useEffect(() => {
    if (autoFocus && !disabled) refs.current[0]?.focus()
  }, [autoFocus, disabled, length])

  const focusBox = (index: number) => {
    const box = refs.current[Math.max(0, Math.min(length - 1, index))]
    box?.focus()
    box?.select()
  }

  // Writes digits starting at `start` and returns the next empty position.
  const fillFrom = (start: number, typed: string) => {
    const incoming = typed.replace(/\D/g, "")
    if (!incoming) return start
    const next = digits.slice()
    let pos = start
    for (const d of incoming) {
      if (pos >= length) break
      next[pos] = d
      pos++
    }
    onChange(next.join("").slice(0, length))
    return pos
  }

  const handleChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value
    if (raw === "") {
      const next = digits.slice()
      next[index] = ""
      onChange(next.join(""))
      return
    }
    const incoming = raw.replace(/\D/g, "")
    // A full code typed, pasted or auto-filled into any box fills everything from the first box.
    if (incoming.length >= length) {
      focusBox(fillFrom(0, incoming))
      return
    }
    // Several digits into an empty box (a partial paste): fill from here.
    // One digit typed over an existing digit (the browser gives old + new): keep the newest.
    focusBox(fillFrom(index, incoming.length > 1 && !digits[index] ? incoming : incoming.slice(-1)))
  }

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault()
      const next = digits.slice()
      next[index - 1] = ""
      onChange(next.join(""))
      focusBox(index - 1)
    } else if (e.key === "ArrowLeft") {
      e.preventDefault()
      focusBox(index - 1)
    } else if (e.key === "ArrowRight") {
      e.preventDefault()
      focusBox(index + 1)
    }
  }

  const handlePaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "")
    if (!pasted) return
    e.preventDefault()
    const start = pasted.length >= length ? 0 : index
    focusBox(fillFrom(start, pasted))
  }

  return (
    <div role="group" aria-label={label} className="flex justify-between gap-2">
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${i + 1} of ${length}`}
          aria-invalid={invalid || undefined}
          maxLength={i === 0 ? length : 1}
          value={digit}
          disabled={disabled}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={(e) => handlePaste(i, e)}
          onFocus={(e) => e.target.select()}
          className={cn(
            "h-12 w-full min-w-0 max-w-12 rounded-lg border border-input bg-transparent text-center text-lg font-semibold tabular-nums outline-none transition-colors",
            "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            "disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30",
            "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
          )}
        />
      ))}
    </div>
  )
}
