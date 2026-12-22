/**
 * Utility functions for the FinPilot AI application.
 * 
 * Core utilities including cn (className merger), formatting, and helpers
 * used throughout the application.
 */

/**
 * Merge Tailwind class names together.
 * Similar to clsx but with TypeScript-friendly types.
 */
export function cn(...classes: (string | undefined | null | boolean)[]) {
  return classes.filter(Boolean).join(" ")
}

/**
 * Format a number as BDT (Bangladeshi Taka).
 * Uses integer representation for precision.
 */
export function formatBDT(amount: number | string, options: { showSymbol?: boolean } = {}): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount
  if (isNaN(num)) return "0৳"

  const sign = num < 0 ? "-" : ""
  const absolute = Math.abs(num)
  
  // Format with 2 decimal places for BDT
  const formatted = absolute.toFixed(2)
  const parts = formatted.split(".")
  const integerPart = parts[0]
  const decimalPart = parts[1] || "00"

  // Add thousands separator
  const re = /(-?\d+)(\d{3})/
  let output = integerPart
  while (re.test(output)) {
    output = output.replace(re, "$1,$2")
  }

  if (options.showSymbol !== false) {
    return `${sign}${output}.${decimalPart}৳`
  }
  return `${sign}${output}.${decimalPart}`
}

/**
 * Parse a BDT string to a number.
 * Handles "৳" symbol and comma separators.
 */
export function parseBDT(value: string): number {
  if (!value) return 0
  // Remove ৳ symbol and commas, then parse
  const cleaned = value.replace(/[\u09F3,]/g, "").trim()
  const num = parseFloat(cleaned)
  return isNaN(num) ? 0 : num
}

/**
 * Format a date in Bengali/English format.
 */
export function formatDate(date: Date | string, locale: "bn" | "en" = "en"): string {
  const d = new Date(date)
  const options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "long",
    day: "numeric",
  }

  if (locale === "bn") {
    return d.toLocaleDateString("bn-BD", options)
  }
  return d.toLocaleDateString("en-US", options)
}

/**
 * Format a date relative to now (e.g., "2 days ago").
 */
export function formatRelativeDate(date: Date | string): string {
  const d = new Date(date)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays < 0) {
    return `in ${Math.abs(diffDays)} days`
  } else if (diffDays === 0) {
    return "today"
  } else if (diffDays === 1) {
    return "yesterday"
  } else if (diffDays < 7) {
    return `${diffDays} days ago`
  } else if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7)
    return `${weeks} week${weeks > 1 ? "s" : ""} ago`
  } else if (diffDays < 365) {
    const months = Math.floor(diffDays / 30)
    return `${months} month${months > 1 ? "s" : ""} ago`
  } else {
    const years = Math.floor(diffDays / 365)
    return `${years} year${years > 1 ? "s" : ""} ago`
  }
}

/**
 * Generate a unique transaction ID.
 */
export function generateTransactionId(): string {
  return `txn_${Math.random().toString(36).substr(2, 9)}${Date.now().toString(36)}`
}

/**
 * Deep clone an object (safe for plain objects).
 */
export function deepClone<T>(obj: T): T {
  if (obj === null || typeof obj !== "object") return obj
  if (Array.isArray(obj)) return obj.map(deepClone) as unknown as T
  
  const cloned: Record<string, unknown> = {}
  for (const key of Object.keys(obj)) {
    cloned[key as keyof T] = deepClone((obj as Record<string, unknown>)[key])
  }
  return cloned as T
}

/**
 * Check if two values are deeply equal (for change detection).
 */
export function isDeepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false
  
  const keysA = Object.keys(a as object)
  const keysB = Object.keys(b as object)
  
  if (keysA.length !== keysB.length) return false
  
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false
    if (!isDeepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) return false
  }
  
  return true
}
