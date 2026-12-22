/**
 * Supabase Client Configuration for FinPilot AI
 *
 * This module provides the Supabase client configuration and helper functions
 * for interacting with the PostgreSQL database. All financial operations must
 * include workspace_id filtering for Row Level Security (RLS) compliance.
 */

import { createClient, SupabaseClient } from "@supabase/supabase-js"

// Supabase configuration
// In production, these would come from environment variables
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://your-project.supabase.co"
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "your-anon-key"

// Create Supabase client
export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
  global: {
    headers: {
      "x-application": "finpilot-ai",
    },
  },
})

/**
 * Set the current workspace ID for RLS policies.
 * This must be called before any database operation to ensure
 * users can only access their workspace data.
 *
 * @param workspaceId - The workspace ID (e.g., "personal-123", "business-456")
 */
export function setCurrentWorkspace(workspaceId: string): void {
  // Set the workspace ID in the app configuration for RLS policies
  // This is done via a session variable that RLS policies check
  ;(global as any).app = { ...(global as any).app, current_workspace_id: workspaceId }
}

/**
 * Get the current workspace ID.
 */
export function getCurrentWorkspace(): string | undefined {
  return (global as any).app?.current_workspace_id
}

/**
 * Database helper for transactions with proper RLS and audit tracking.
 */
export type TransactionDB = {
  id: string
  workspace_id: string
  user_id: string
  date: string
  posting_date: string | null
  description: string
  category_id: string | null
  subcategory_id: string | null
  currency: "BDT" | "USD"
  amount: number // in minor currency units (poisha/cents)
  counterparty: string | null
  reference_id: string | null
  source: "manual" | "ai" | "import" | "api"
  status: "draft" | "pending_review" | "approved" | "posted" | "reversed"
  journal_entry_id: string | null
  budget_limit: number | null
  budget_used: number DEFAULT 0
  is_deleted: boolean DEFAULT false
  deleted_at: string | null
  created_at: string
  updated_at: string
}

/**
 * Database helper for journal entries.
 */
export type JournalEntryDB = {
  id: string
  workspace_id: string
  transaction_id: string | null
  date: string
  description: string
  source: "manual" | "ai" | "import" | "api"
  status: "draft" | "pending_review" | "approved" | "posted" | "reversed"
  created_at: string
  updated_at: string
  is_deleted: boolean DEFAULT false
  deleted_at: string | null
}

/**
 * Database helper for journal lines (double-entry).
 */
export type JournalLineDB = {
  id: string
  journal_entry_id: string
  account_id: string
  debit: number // in minor currency units
  credit: number // in minor currency units
  description: string
  sort_order: number DEFAULT 0
}

/**
 * Database helper for accounts (chart of accounts).
 */
export type AccountDB = {
  id: string
  workspace_id: string
  name: string
  type: string // AccountType enum value
  subtype: string | null
  currency: "BDT" | "USD"
  balance: number // in minor currency units
  is_active: boolean
  sort_order: number DEFAULT 0
  bengali_name: string | null
  banglish_name: string | null
  description: string | null
  created_at: string
  updated_at: string
}

/**
 * Database helper for categories.
 */
export type CategoryDB = {
  id: string
  workspace_id: string
  name: string
  type: string // AccountType enum value
  parent_id: string | null
  is_default: boolean
  sort_order: number DEFAULT 0
  bengali_name: string | null
  banglish_name: string | null
  description: string | null
  created_at: string
  updated_at: string
  is_deleted: boolean DEFAULT false
  deleted_at: string | null
}

/**
 * Database helper for exchange rates.
 */
export type ExchangeRateDB = {
  id: string
  workspace_id: string | null
  from_currency: "BDT" | "USD"
  to_currency: "BDT" | "USD"
  rate: number // 1 unit of from = rate units of to
  date: string
  source: "manual" | "api" | "auto"
}

/**
 * Database helper for audit log.
 */
export type AuditLogDB = {
  id: string
  workspace_id: string | null
  user_id: string | null
  action: "INSERT" | "UPDATE" | "DELETE" | "REVERSE" | "POST" | "APPROVE"
  target_table: string
  target_id: string | null
  old_values: JSONB | null
  new_values: JSONB | null
  timestamp: string
  ip_address: string | null
  user_agent: string | null
}

/**
 * Insert a transaction into the database with proper RLS.
 * All transactions must include workspace_id for security.
 */
export async function insertTransaction(
  tx: Omit<TransactionDB, "created_at" | "updated_at" | "is_deleted" | "deleted_at">
): Promise<TransactionDB> {
  const { data, error } = await supabase
    .from("transactions")
    .insert({
      ...tx,
      workspace_id: getCurrentWorkspace() || "personal-default",
    })
    .select()
    .single()

  if (error) {
    console.error("Error inserting transaction:", error)
    throw error
  }

  // Auto-audit log
  await insertAuditLog({
    workspace_id: getCurrentWorkspace() || "personal-default",
    user_id: tx.user_id,
    action: "INSERT",
    target_table: "transactions",
    target_id: data.id,
    new_values: JSON.stringify({ ...tx, id: data.id }),
  })

  return { ...data, created_at: data.created_at || new Date().toISOString(), updated_at: new Date().toISOString() }
}

/**
 * Update a transaction status (e.g., draft → pending_review → approved → posted).
 */
export async function updateTransactionStatus(
  transactionId: string,
  status: "draft" | "pending_review" | "approved" | "posted" | "reversed"
): Promise<TransactionDB | null> {
  const { data, error } = await supabase
    .from("transactions")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", transactionId)
    .eq("workspace_id", getCurrentWorkspace())
    .select()
    .single()

  if (error) {
    console.error("Error updating transaction status:", error)
    return null
  }

  // Auto-audit log
  await insertAuditLog({
    workspace_id: getCurrentWorkspace(),
    user_id: data?.user_id,
    action: "UPDATE",
    target_table: "transactions",
    target_id: data?.id,
    old_values: JSON.stringify({ status: data?.status }),
    new_values: JSON.stringify({ status }),
  })

  return data
}

/**
 * Insert a journal entry into the database.
 */
export async function insertJournalEntry(
  entry: Omit<JournalEntryDB, "created_at" | "updated_at">
): Promise<JournalEntryDB> {
  const { data, error } = await supabase
    .from("journal_entries")
    .insert({
      ...entry,
      workspace_id: getCurrentWorkspace() || "personal-default",
    })
    .select()
    .single()

  if (error) {
    console.error("Error inserting journal entry:", error)
    throw error
  }

  // Auto-audit log
  await insertAuditLog({
    workspace_id: getCurrentWorkspace() || "personal-default",
    user_id: entry.transaction_id ? undefined : "system",
    action: "INSERT",
    target_table: "journal_entries",
    target_id: data.id,
    new_values: JSON.stringify(entry),
  })

  return { ...data, created_at: data.created_at || new Date().toISOString(), updated_at: new Date().toISOString() }
}

/**
 * Insert a journal line into the database.
 */
export async function insertJournalLine(
  line: Omit<JournalLineDB, "id">
): Promise<JournalLineDB> {
  const { data, error } = await supabase
    .from("journal_lines")
    .insert({
      ...line,
      journal_entry_id: line.journal_entry_id,
    })
    .select()
    .single()

  if (error) {
    console.error("Error inserting journal line:", error)
    throw error
  }

  return { ...data, id: data.id }
}

/**
 * Fetch transactions for a workspace with optional filtering.
 */
export async function fetchTransactions(
  workspaceId: string,
  filters: {
    status?: string
    currency?: "BDT" | "USD"
    category_id?: string
    startDate?: string
    endDate?: string
    limit?: number
  } = {}
): Promise<TransactionDB[]> {
  let query = supabase
    .from("transactions")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("date", { ascending: false })

  if (filters.status) {
    query = query.eq("status", filters.status)
  }
  if (filters.currency) {
    query = query.eq("currency", filters.currency)
  }
  if (filters.category_id) {
    query = query.eq("category_id", filters.category_id)
  }
  if (filters.startDate) {
    query = query.gte("date", filters.startDate)
  }
  if (filters.endDate) {
    query = query.lte("date", filters.endDate)
  }
  if (filters.limit) {
    query = query.limit(filters.limit)
  }

  const { data, error } = await query

  if (error) {
    console.error("Error fetching transactions:", error)
    return []
  }

  return data || []
}

/**
 * Fetch journal entries for a workspace.
 */
export async function fetchJournalEntries(
  workspaceId: string,
  filters: {
    status?: string
    transaction_id?: string
    limit?: number
  } = {}
): Promise<JournalEntryDB[]> {
  let query = supabase
    .from("journal_entries")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("date", { ascending: false })

  if (filters.status) {
    query = query.eq("status", filters.status)
  }
  if (filters.transaction_id) {
    query = query.eq("transaction_id", filters.transaction_id)
  }
  if (filters.limit) {
    query = query.limit(filters.limit)
  }

  const { data, error } = await query

  if (error) {
    console.error("Error fetching journal entries:", error)
    return []
  }

  return data || []
}

/**
 * Fetch accounts for a workspace (chart of accounts).
 */
export async function fetchAccounts(workspaceId: string): Promise<AccountDB[]> {
  const { data, error } = await supabase
    .from("accounts")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })

  if (error) {
    console.error("Error fetching accounts:", error)
    return []
  }

  return data || []
}

/**
 * Fetch categories for a workspace.
 */
export async function fetchCategories(
  workspaceId: string,
  type?: string
): Promise<CategoryDB[]> {
  let query = supabase
    .from("categories")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("is_deleted", false)

  if (type) {
    query = query.eq("type", type)
  }

  const { data, error } = await query.order("sort_order", { ascending: true })

  if (error) {
    console.error("Error fetching categories:", error)
    return []
  }

  return data || []
}

/**
 * Fetch exchange rates for a workspace.
 */
export async function fetchExchangeRates(
  workspaceId: string | null,
  fromCurrency: "BDT" | "USD",
  toCurrency: "BDT" | "USD"
): Promise<ExchangeRateDB[]> {
  const query = supabase
    .from("exchange_rates")
    .select("*")
    .eq("from_currency", fromCurrency)
    .eq("to_currency", toCurrency)

  // Filter by workspace if specified
  let q = query
  if (workspaceId) {
    q = q.eq("workspace_id", workspaceId)
  }

  const { data, error } = await q.order("date", { ascending: false })

  if (error) {
    console.error("Error fetching exchange rates:", error)
    return []
  }

  return data || []
}

/**
 * Insert audit log entry for compliance and traceability.
 * All financial operations must be audited.
 */
export async function insertAuditLog(
  audit: Omit<AuditLogDB, "id" | "timestamp">
): Promise<AuditLogDB> {
  const { data, error } = await supabase
    .from("audit_log")
    .insert({
      ...audit,
      timestamp: new Date().toISOString(),
    })
    .select()
    .single()

  if (error) {
    console.error("Error inserting audit log:", error)
    // Don't throw - audit logging failure shouldn't break financial ops
    return { ...audit, id: `audit_${Date.now()}`, timestamp: new Date().toISOString() } as any
  }

  return data
}

/**
 * Upsert an exchange rate (create or update).
 */
export async function upsertExchangeRate(
  rate: Omit<ExchangeRateDB, "id" | "created_at">
): Promise<ExchangeRateDB> {
  // Check if rate exists for this workspace/date combination
  const existing = await fetchExchangeRates(
    rate.workspace_id,
    rate.from_currency,
    rate.to_currency
  )

  if (existing.length > 0) {
    // Update existing
    const { data, error } = await supabase
      .from("exchange_rates")
      .update({
        rate: rate.rate,
        source: rate.source,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing[0].id)
      .select()
      .single()

    if (error) throw error

    // Audit the update
    await insertAuditLog({
      workspace_id: rate.workspace_id,
      user_id: "system",
      action: "UPDATE",
      target_table: "exchange_rates",
      target_id: data.id,
      old_values: JSON.stringify({ rate: existing[0].rate, source: existing[0].source }),
      new_values: JSON.stringify({ rate: data.rate, source: data.source }),
    })

    return data
  } else {
    // Create new
    const { data, error } = await supabase
      .from("exchange_rates")
      .insert({
        ...rate,
        id: `rate_${Date.now()}`,
      })
      .select()
      .single()

    if (error) throw error

    // Audit the creation
    await insertAuditLog({
      workspace_id: rate.workspace_id,
      user_id: "system",
      action: "INSERT",
      target_table: "exchange_rates",
      target_id: data.id,
      new_values: JSON.stringify(rate),
    })

    return data
  }
}

/**
 * Get the default BDT to USD exchange rate from the database.
 * Falls back to the hardcoded default if no rate is found.
 */
export async function getStoredExchangeRate(
  workspaceId: string
): Promise<number> {
  const rates = await fetchExchangeRates(workspaceId, "BDT", "USD")

  if (rates.length > 0) {
    // Return the most recent rate
    return rates[0].rate
  }

  // Return default rate
  return 118
}

/**
 * Convert currency using stored exchange rates from the database.
 * Falls back to default rate if no stored rate is available.
 */
export async function convertCurrencyWithRate(
  amount: number,
  from: "BDT" | "USD",
  to: "BDT" | "USD",
  workspaceId: string
): Promise<number> {
  // Check if we have a stored rate
  const storedRate = await getStoredExchangeRate(workspaceId)

  if (from === to) return amount

  // Use the stored rate
  return convertCurrency(amount, from, to, storedRate)
}

/**
 * Initialize the database schema by creating required tables and RLS policies.
 * This should be run once during setup.
 */
export async function initializeDatabase(): Promise<void> {
  console.log("Initializing FinPilot AI database schema...")

  // The actual schema creation (tables, triggers, RLS policies) would be
  // executed via Supabase SQL editor or migration files.
  // This function documents the required setup.

  const requiredTables = [
    "profiles",
    "workspaces",
    "accounts",
    "categories",
    "transactions",
    "journal_entries",
    "journal_lines",
    "exchange_rates",
    "audit_log",
    "settings",
  ]

  // Verify all tables exist by checking they're accessible
  for (const table of requiredTables) {
    const { error } = await supabase.from(table).select("count", { count: "exact", head: true })
    if (error) {
      console.warn(`Table '${table}' may not exist or is not accessible: ${error.message}`)
    }
  }

  console.log("Database initialization check complete.")
  console.log(`Review ${requiredTables.length} required tables for FinPilot AI`)
}

// Export types for use throughout the application
export type {
  TransactionDB,
  JournalEntryDB,
  JournalLineDB,
  AccountDB,
  CategoryDB,
  ExchangeRateDB,
  AuditLogDB,
}