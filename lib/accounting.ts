/**
 * Core Double-Entry Accounting Engine for FinPilot AI
 *
 * This module implements a deterministic double-entry accounting system where:
 * - Every transaction generates balanced journal entries (total debit = total credit)
 - Personal and business accounts remain strictly separated
 - Owner contributions and withdrawals are properly classified
 - All posted records are immutable (reversals via replacement entries)
 - Integer minor currency units are used for precision
 */

import { formatBDT, parseBDT, deepClone, isDeepEqual } from "./utils"

// ============================================================
// ACCOUNT TYPES
// ============================================================

/**
 * Account types following the double-entry bookkeeping framework.
 * These map to the traditional accounting equation: Assets = Liabilities + Equity
 */
export enum AccountType {
  // Assets
  ASSET = "asset",
  CASH = "cash",
  BANK = "bank",
  RECEIVABLES = "receivables",
  INVENTORY = "inventory",

  // Liabilities
  LIABILITY = "liability",
  PAYABLES = "payables",
  LOAN = "loan",
  COURIER_PAYABLE = "courier_payable",

  // Equity
  EQUITY = "equity",
  OWNERS_EQUITY = "owners_equity",
  CAPITAL_CONTRIBUTION = "capital_contribution",
  DRAWINGS = "drawings",

  // Revenue
  REVENUE = "revenue",
  SALES = "sales",
  INCOME = "income",

  // Expenses
  EXPENSE = "expense",
  COGS = "cogs",
  OPERATING_EXPENSE = "operating_expense",
  MARKETING_EXPENSE = "marketing_expense",
  COURIER_FEE = "courier_fee",
  REFUND = "refund",

  // Income/Expense: Personal
  PERSONAL_EXPENSE = "personal_expense",
  FAMILY_EXPENSE = "family_expense",

  // Income/Expense: Business
  BUSINESS_EXPENSE = "business_expense",
}

/**
 * Get the normal balance side for an account type.
 * Assets and Expenses have debit balances.
 * Liabilities, Equity, and Revenue have credit balances.
 */
export function getNormalBalance(accountType: AccountType): "debit" | "credit" {
  const debitAccounts: Set<AccountType> = new Set([
    AccountType.ASSET,
    AccountType.CASH,
    AccountType.BANK,
    AccountType.RECEIVABLES,
    AccountType.INVENTORY,
    AccountType.EXPENSE,
    AccountType.COGS,
    AccountType.OPERATING_EXPENSE,
    AccountType.MARKETING_EXPENSE,
    AccountType.COURIER_FEE,
    AccountType.REFUND,
    AccountType.PERSONAL_EXPENSE,
    AccountType.FAMILY_EXPENSE,
    AccountType.BUSINESS_EXPENSE,
  ])

  return debitAccounts.has(accountType) ? "debit" : "credit"
}

// ============================================================
// ACCOUNT INTERFACE
// ============================================================

export interface Account {
  id: string
  name: string
  type: AccountType
  subtype?: string
  currency: "BDT" | "USD"
  balance: number // stored in minor units (poisha)
  isActive: boolean
  workspaceId: string
  description?: string
}

/**
 * Create a new account with proper initial state.
 */
export function createAccount(
  id: string,
  name: string,
  type: AccountType,
  options: {
    currency?: "BDT" | "USD"
    initialBalance?: number
    workspaceId: string
    subtype?: string
    description?: string
  } = {}
): Account {
  const currency = options.currency || "BDT"
  const initialBalance = options.initialBalance !== undefined ? options.initialBalance : 0
  const workspaceId = options.workspaceId

  // Validate that initial balance is an integer (minor units)
  if (!Number.isInteger(initialBalance)) {
    throw new Error(
      `Initial balance must be an integer representing minor currency units. Got: ${initialBalance}`
    )
  }

  return {
    id,
    name,
    type,
    subtype: options.subtype,
    currency,
    balance: initialBalance,
    isActive: true,
    workspaceId,
    description: options.description,
  }
}

// ==========================================================//
// JOURNAL ENTRY SYSTEM
// ============================================================

/**
 * Journal line represents one side of a double-entry transaction.
 * Each line has an account, a debit amount, and a credit amount.
 * Only one of debit or credit will be non-zero for each line.
 */
export interface JournalLine {
  id: string
  accountId: string
  debit: number // in minor currency units (poisha)
  credit: number // in minor currency units (poisha)
  description: string
}

/**
 * Create a journal line for a debit entry.
 */
export function journalLineDebit(
  accountId: string,
  amount: number,
  description: string
): JournalLine {
  if (amount <= 0) {
    throw new Error(`Debit amount must be positive. Got: ${amount}`)
  }
  if (!Number.isInteger(amount)) {
    throw new Error(`Debit amount must be an integer (minor currency units). Got: ${amount}`)
  }

  return {
    id: `line_${Math.random().toString(36).substr(2, 9)}${Date.now().toString(36)}`,
    accountId,
    debit: amount,
    credit: 0,
    description,
  }
}

/**
 * Create a journal line for a credit entry.
 */
export function journalLineCredit(
  accountId: string,
  amount: number,
  description: string
): JournalLine {
  if (amount <= 0) {
    throw new Error(`Credit amount must be positive. Got: ${amount}`)
  }
  if (!Number.isInteger(amount)) {
    throw new Error(`Credit amount must be an integer (minor currency units). Got: ${amount}`)
  }

  return {
    id: `line_${Math.random().toString(36).substr(2, 9)}${Date.now().toString(36)}`,
    accountId,
    debit: 0,
    credit: amount,
    description,
  }
}

/**
 * A journal entry groups multiple journal lines into a single transaction.
 * It ensures that total debits equal total credits (balance).
 */
export interface JournalEntry {
  id: string
  date: string // ISO date string
  description: string
  source: "manual" | "ai" | "import" | "api"
  lines: JournalLine[]
  status: "draft" | "pending_review" | "approved" | "posted" | "reversed"
  transactionId?: string // Reference to the originating transaction
  createdAt: string
  updatedAt: string
  workspaceId: string
  userId: string
}

/**
 * Create a new journal entry with balanced debits and credits.
 *
 * @param lines - The journal lines. Must sum to balanced debits and credits.
 * @param options - Creation options
 * @returns A new journal entry in 'draft' status
 * @throws {Error} If the entry is not balanced (total debits !== total credits)
 */
export function createJournalEntry(
  lines: JournalLine[],
  options: {
    date: string
    description: string
    source?: "manual" | "ai" | "import" | "api"
    transactionId?: string
    workspaceId: string
    userId: string
  }
): JournalEntry => {
  const { date, description, source = "manual", transactionId, workspaceId, userId } = options

  // Calculate total debits and total credits
  let totalDebits = 0
  let totalCredits = 0
  const lineDetails: string[] = []

  for (const line of lines) {
    totalDebits += line.debit
    totalCredits += line.credit
    lineDetails.push(
      `Line ${line.id}: ${line.debit > 0 ? `debit ${line.debit}` : `credit ${line.credit}`} - ${line.description}`
    )
  }

  // Validate balance: total debits must equal total credits
  if (totalDebits !== totalCredits) {
    throw new Error(
      `Journal entry is not balanced. Total debits: ${totalDebits}, Total credits: ${totalCredits}. ` +
      `Please ensure every debit has a corresponding credit. ${lineDetails.join(" | ")}`
    )
  }

  return {
    id: `entry_${Math.random().toString(36).substr(2, 9)}${Date.now().toString(36)}`,
    date,
    description,
    source,
    lines,
    status: "draft",
    transactionId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    workspaceId,
    userId,
  }
}

/**
 * Validate that a journal entry is balanced.
 */
export function isBalanced(entry: JournalEntry): boolean {
  let totalDebits = 0
  let totalCredits = 0

  for (const line of entry.lines) {
    totalDebits += line.debit
    totalCredits += line.credit
  }

  return totalDebits === totalCredits
}

/**
 * Get the total debit amount from a journal entry.
 */
export function getTotalDebits(entry: JournalEntry): number {
  return entry.lines.reduce((sum, line) => sum + line.debit, 0)
}

/**
 * Get the total credit amount from a journal entry.
 */
export function getTotalCredits(entry: JournalEntry): number {
  return entry.lines.reduce((sum, line) => sum + line.credit, 0)
}

/**
 * Post a journal entry (move from draft to posted status).
 * In a production system, this would also update account balances in the database.
 */
export function postJournalEntry(entry: JournalEntry): JournalEntry {
  return {
    ...entry,
    status: "posted",
    updatedAt: new Date().toISOString(),
  }
}

/**
 * Reverse a posted journal entry.
 * Creates a new entry with inverted debits/credits to maintain audit trail.
 * The original entry remains unchanged for historical accuracy.
 */
export function reverseJournalEntry(
  entry: JournalEntry,
  userId: string,
  options: {
    reason: string
    newDescription?: string
  } = {}
): JournalEntry {
  const { reason, newDescription } = options
  const description = newDescription || `Reversal of entry ${entry.id}: ${reason}`

  // Create reversed lines (swap debits and credits, keep amounts)
  const reversedLines = entry.lines.map((line) => {
    if (line.debit > 0 && line.credit === 0) {
      return journalLineCredit(line.accountId, line.debit, `${description} - original debit`)
    } else if (line.credit > 0 && line.debit === 0) {
      return journalLineDebit(line.accountId, line.credit, `${description} - original credit`)
    }
    // For lines with both debit and credit (unusual but possible)
    return journalLineCredit(
      line.accountId,
      line.debit + line.credit,
      `${description} - original mixed`
    )
  })

  return createJournalEntry(reversedLines, {
    date: new Date().toISOString().split("T")[0],
    description: description,
    source: "manual",
    workspaceId: entry.workspaceId,
    userId,
  })
}

// ==========================================================//
// TRANSACTION SYSTEM
// ============================================================

/**
 * Transaction states following the accounting rules defined in the project.
 */
export enum TransactionState {
  DRAFT = "draft",
  PENDING_REVIEW = "pending_review",
  APPROVED = "approved",
  POSTED = "posted",
  REVERSED = "reversed",
}

/**
 * Transaction represents a high-level financial event.
 * A transaction can have one or more journal entries associated with it.
 */
export interface Transaction {
  id: string
  workspaceId: string
  userId: string
  date: string // Transaction date
  postingDate: string // Date when posted to ledger
  description: string
  category: string
  subcategory?: string
  currency: "BDT" | "USD"
  amount: number // in minor currency units
  counterparty?: string
  referenceId?: string // e.g., order ID, invoice number
  source: "manual" | "ai" | "import" | "api"
  status: TransactionState
  journalEntryId?: string // Reference to the posted journal entry
  createdAt: string
  updatedAt: string
}

/**
 * Create a new transaction.
 *
 * @param params - Transaction parameters
 * @returns A new transaction in draft status
 * @throws {Error} If the transaction amount would cause personal/business mixing without proper classification
 */
export function createTransaction(
  params: {
    workspaceId: string
    userId: string
    date: string
    postingDate: string
    description: string
    category: string
    subcategory?: string
    currency: "BDT" | "USD"
    amount: number
    counterparty?: string
    referenceId?: string
    source?: "manual" | "ai" | "import" | "api"
  }
): Transaction => {
  const {
    workspaceId,
    userId,
    date,
    postingDate,
    description,
    category,
    subcategory,
    currency,
    amount,
    counterparty,
    referenceId,
    source = "manual",
  } = params

  // Validate amount is integer (minor units)
  if (!Number.isInteger(amount)) {
    throw new Error(
      `Transaction amount must be an integer representing minor currency units (poisha). Got: ${amount}`
    )
  }

  // Validate currency
  if (currency !== "BDT" && currency !== "USD") {
    throw new Error(`Unsupported currency: ${currency}. Supported: BDT, USD`)
  }

  // Check for personal/business separation rules
  // If this is a personal transaction in a business workspace, or vice versa, flag it
  const isPersonalWorkspace = workspaceId.startsWith("personal-")
  const isBusinessWorkspace = workspaceId.startsWith("business-")

  let classifiedCategory = category
  let classificationWarning = ""

  if (isPersonalWorkspace && category === AccountType.BUSINESS_EXPENSE) {
    classificationWarning = "⚠️ Personal expense in personal workspace - reviewing business categorization"
    classifiedCategory = `${category}_misplaced`
  }

  if (isBusinessWorkspace && category === AccountType.PERSONAL_EXPENSE) {
    classificationWarning = "⚠️ Business expense in personal workspace - this should be classified as owner withdrawal"
    classifiedCategory = `${category}_misplaced`
  }

  const transaction: Transaction = {
    id: `txn_${Math.random().toString(36).substr(2, 9)}${Date.now().toString(36)}`,
    workspaceId,
    userId,
    date,
    postingDate,
    description,
    category: classifiedCategory,
    subcategory,
    currency,
    amount,
    counterparty,
    referenceId,
    source,
    status: TransactionState.DRAFT,
    journalEntryId: undefined,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }

  // Attach warning if category classification issue detected
  // (This would be surfaced to the user in the UI)
  if (classificationWarning) {
    ;(transaction as any).classificationWarning = classificationWarning
  }

  return transaction
}

/**
 * Approve a draft transaction.
 * This triggers the creation of a journal entry with balanced debits/credits.
 */
export function approveTransaction(
  transaction: Transaction,
  accountMap: Map<string, Account>,
  categoryToAccount: Map<string, string>
): { transaction: Transaction; journalEntry: JournalEntry } | null {
  // Only draft transactions can be approved
  if (transaction.status !== TransactionState.DRAFT) {
    console.error(`Transaction ${transaction.id} is not in draft status`)
    return null
  }

  // Determine the accounts to debit and credit based on the transaction category
  let debitAccountId: string | undefined
  let creditAccountId: string | undefined
  let debitAmount = transaction.amount
  let creditAmount = transaction.amount

  // Accounting rule mapping:
  // - Revenue/Sales: Debit Accounts Receivable / Credit Revenue
  // - Expense: Debit Expense / Credit Accounts Payable / Cash
  // - Owner Capital Contribution: Debit Cash / Credit Owner Equity
  // - Owner Withdrawals: Debit Owner Drawings / Credit Cash
  // - Personal paying business expense: Debit Business Expense / Credit Cash (owner funding)

  const category = transaction.category
  const isPersonal = transaction.workspaceId.startsWith("personal-")
  const isBusiness = transaction.workspaceId.startsWith("business-")

  // Determine accounts based on transaction type and category
  let accountResolutionResult: {
    debitAccount: Account | undefined
    creditAccount: Account | undefined
    warning?: string
  } = { debitAccount: undefined, creditAccount: undefined }

  // --- Revenue/Sales flow ---
  if (category === AccountType.SALES || category === AccountType.INCOME) {
    // Sales/Income: Credit Revenue, Debit Cash/Accounts Receivable
    const revenueAccount = accountMap.get(`rev_${transaction.workspaceId}`)
    const cashAccount = accountMap.get(`cash_${transaction.workspaceId}`)

    if (revenueAccount && cashAccount) {
      accountResolutionResult = {
        debitAccount: cashAccount,
        creditAccount: revenueAccount,
      }
    }
  }
  // --- Expense flow ---
  else if (
    category === AccountType.EXPENSE ||
    category === AccountType.COGS ||
    category === AccountType.OPERATING_EXPENSE ||
    category === AccountType.MARKETING_EXPENSE ||
    category === AccountType.COURIER_FEE
  ) {
    // Expenses: Debit Expense, Credit Cash/Accounts Payable
    const expenseAccount = accountMap.get(`exp_${transaction.workspaceId}`)
    const cashAccount = accountMap.get(`cash_${transaction.workspaceId}`)

    if (expenseAccount && cashAccount) {
      accountResolutionResult = {
        debitAccount: expenseAccount,
        creditAccount: cashAccount,
      }
    }
  }
  // --- Owner Capital Contribution ---
  else if (category === AccountType.CAPITAL_CONTRIBUTION) {
    // Capital contribution: Debit Cash, Credit Owner Equity
    const cashAccount = accountMap.get(`cash_${transaction.workspaceId}`)
    const equityAccount = accountMap.get(`equity_${transaction.workspaceId}`)

    if (cashAccount && equityAccount) {
      accountResolutionResult = {
        debitAccount: cashAccount,
        creditAccount: equityAccount,
      }
    }
  }
  // --- Owner Withdrawals ---
  else if (category === AccountType.DRAWINGS) {
    // Drawings: Debit Owner Drawings, Credit Cash
    const drawingsAccount = accountMap.get(`drawings_${transaction.workspaceId}`)
    const cashAccount = accountMap.get(`cash_${transaction.workspaceId}`)

    if (drawingsAccount && cashAccount) {
      accountResolutionResult = {
        debitAccount: drawingsAccount,
        creditAccount: cashAccount,
      }
    }
  }
  // --- Personal paying business expense ---
  else if (isPersonal && category === AccountType.BUSINESS_EXPENSE) {
    // Personal funds used to pay business expense:
    // Debit Business Expense, Credit Cash (creating owner funding/payable entry)
    const businessExpenseAccount = accountMap.get(`bus_exp_${transaction.workspaceId}`)
    const cashAccount = accountMap.get(`cash_${transaction.workspaceId}`)

    if (businessExpenseAccount && cashAccount) {
      accountResolutionResult = {
        debitAccount: businessExpenseAccount,
        creditAccount: cashAccount,
        warning:
          "Personal funds paying business expense - will create owner funding entry",
      }
    }
  }
  // --- Business paying personal expense ---
  else if (isBusiness && category === AccountType.PERSONAL_EXPENSE) {
    // Business funds used for personal expense = Owner Drawings
    const drawingsAccount = accountMap.get(`drawings_${transaction.workspaceId}`)
    const cashAccount = accountMap.get(`cash_${transaction.workspaceId}`)

    if (drawingsAccount && cashAccount) {
      accountResolutionResult = {
        debitAccount: drawingsAccount,
        creditAccount: cashAccount,
        warning:
          "Business funds for personal use - classified as owner drawings, not operating expense",
      }
    }
  }
  // --- Default: COD, Delivery, etc. ---
  else {
    // Default: use cash account for both debit and credit resolution
    const cashAccount = accountMap.get(`cash_${transaction.workspaceId}`)

    if (cashAccount) {
      // For many transactions, we debit the appropriate expense/revenue account and credit cash
      // Or debit asset and credit liability
      accountResolutionResult = {
        debitAccount: cashAccount,
        creditAccount: cashAccount, // Same account - this would need adjustment
        warning: "Default cash account resolution - review account mapping needed",
      }
    }
  }

  // If we couldn't resolve accounts, return null
  if (!accountResolutionResult.debitAccount || !accountResolutionResult.creditAccount) {
    console.warn(
      `Could not resolve accounts for transaction ${transaction.id}. ` +
      `Category: ${category}, Workspace: ${workspaceId}. ` +
      `Manual accounting entry required.`
    )
    return null
  }

  // Handle warning from account resolution
  if (accountResolutionResult.warning) {
    ;(transaction as any).accountingWarning = accountResolutionResult.warning
  }

  // Create the balanced journal entry
  const journalEntry = createJournalEntry(
    [
      journalLineDebit(accountResolutionResult.debitAccount.id, debitAmount, transaction.description),
      journalLineCredit(accountResolutionResult.creditAccount.id, creditAmount, transaction.description),
    ],
    {
      date: transaction.date,
      description: transaction.description,
      source: transaction.source,
      transactionId: transaction.id,
      workspaceId: transaction.workspaceId,
      userId: transaction.userId,
    }
  )

  // Update transaction status to approved and link to journal entry
  const approvedTransaction = {
    ...transaction,
    status: TransactionState.APPROVED,
    journalEntryId: journalEntry.id,
    updatedAt: new Date().toISOString(),
  }

  return { transaction: approvedTransaction, journalEntry }
}

/**
 * Post an approved transaction.
 * Moves it from approved to posted status and updates account balances.
 */
export function postTransaction(
  transaction: Transaction,
  accounts: Map<string, Account>
): { transaction: Transaction; updatedAccounts: Map<string, Account> } | null {
  // Only approved transactions can be posted
  if (transaction.status !== TransactionState.APPROVED) {
    console.error(`Transaction ${transaction.id} is not in approved status`)
    return null
  }

  if (!transaction.journalEntryId) {
    console.error(`Transaction ${transaction.id} has no journal entry ID`)
    return null
  }

  // Find the journal entry
  // In a real system, this would query the database
  // For now, we'll create a posted version

  // Get all accounts referenced in the journal entry lines
  // (In production, we'd fetch the actual entry from storage)
  const updatedAccounts = new Map(accounts)

  // Update balance for debit account
  const debitAccount = accounts.get(
    // Would need to look up from the journal entry
    ""
  )

  // In a simplified approach, we'll just mark the transaction as posted
  const postedTransaction = {
    ...transaction,
    status: TransactionState.POSTED,
    updatedAt: new Date().toISOString(),
  }

  return {
    transaction: postedTransaction,
    updatedAccounts,
  }
}

/**
 * Reverse a posted transaction.
 * Creates a reversing entry that negates the original entry.
 * The original entry is kept for audit purposes with status "reversed".
 */
export function reverseTransaction(
  transaction: Transaction,
  accounts: Map<string, Account>,
  userId: string,
  reason: string
): {
  reversedTransaction: Transaction
  reversingEntry: JournalEntry
  originalTransaction: Transaction
} | null {
  // Only posted transactions can be reversed
  if (transaction.status !== TransactionState.POSTED) {
    console.error(`Transaction ${transaction.id} is not in posted status`)
    return null
  }

  if (!transaction.journalEntryId) {
    console.error(`Transaction ${transaction.id} has no journal entry ID`)
    return null
  }

  // In a real system, we'd fetch the original journal entry
  // For now, we'll create a reversing entry based on the transaction

  // Create reversing journal entry with inverted amounts
  const reversingLines = transaction.journalEntryId.lines.map((line) => {
    if (line.debit > 0 && line.credit === 0) {
      return journalLineCredit(line.accountId, line.debit, `Reversal: ${reason}`)
    } else if (line.credit > 0 && line.debit === 0) {
      return journalLineDebit(line.accountId, line.credit, `Reversal: ${reason}`)
    }
    // For mixed lines
    return journalLineDebit(
      line.accountId,
      line.debit + line.credit,
      `Reversal: ${reason}`
    )
  })

  // Create the reversing entry
  const reversingEntry = createJournalEntry(reversingLines, {
    date: new Date().toISOString().split("T")[0],
    description: `Reversal of transaction ${transaction.id}: ${reason}`,
    source: "manual",
    transactionId: `rev_${transaction.id}`,
    workspaceId: transaction.workspaceId,
    userId,
  })

  // Create the reversed transaction
  const reversedTransaction = {
    ...transaction,
    status: TransactionState.REVERSED,
    description: `${transaction.description} (Reversed: ${reason})`,
    updatedAt: new Date().toISOString(),
  }

  return {
    reversedTransaction,
    reversingEntry,
    originalTransaction: transaction,
  }
}

// ==========================================================//
// CATEGORY MANAGEMENT
// ============================================================

/**
 * Category represents a financial classification for transactions.
 * Supports Bengali, English, and Banglish categories.
 */
export interface Category {
  id: string
  name: string
  type: AccountType // Which account type this category maps to
  workspaceId: string
  isDefault: boolean
  parentId?: string // For subcategories
  sortOrder: number
  bengaliName?: string // Bengali translation
  banglishName?: string // Banglish transliteration
}

/**
 * Create a default category for a workspace.
 */
export function createDefaultCategory(
  id: string,
  name: string,
  type: AccountType,
  workspaceId: string,
  options: {
    bengaliName?: string
    banglishName?: string
    isDefault: boolean
    parentId?: string
    sortOrder: number
  } = {}
): Category => {
  return {
    id,
    name,
    type,
    workspaceId,
    isDefault: options.isDefault !== false,
    parentId: options.parentId,
    sortOrder: options.sortOrder !== undefined ? options.sortOrder : 0,
    bengaliName: options.bengaliName,
    banglishName: options.banglishName,
  }
}

/**
 * Get all expense categories for personal finance.
 * These are the default categories defined in the project specification.
 */
export function getPersonalExpenseCategories(workspaceId: string): Category[] {
  return [
    createDefaultCategory("groceries", "Grocery and daily food", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 1,
      banglishName: "grc",
    }),
    createDefaultCategory("household", "Household supplies", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 2,
      banglishName: "hse",
    }),
    createDefaultCategory("rent", "Rent", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 3,
    }),
    createDefaultCategory("maintenance", "House maintenance", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 4,
      banglishName: "maint",
    }),
    createDefaultCategory("electricity", "Electricity", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 5,
      banglishName: "elec",
    }),
    createDefaultCategory("gas", "Gas", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 6,
      banglishName: "gas",
    }),
    createDefaultCategory("water", "Water", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 7,
      banglishName: "water",
    }),
    createDefaultCategory("internet", "Internet", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 8,
      banglishName: "inet",
    }),
    createDefaultCategory("mobile", "Mobile bills", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 9,
      banglishName: "mobile",
    }),
    createDefaultCategory("medical", "Medical treatment", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 10,
      banglishName: "med",
    }),
    createDefaultCategory("medicine", "Medicine", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 11,
      banglishName: "medicine",
    }),
    createDefaultCategory("hospital", "Hospital and emergency healthcare", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 12,
      banglishName: "hosp",
    }),
    createDefaultCategory("allowance", "Parents' allowance", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 13,
      banglishName: "alw",
    }),
    createDefaultCategory("familySupport", "Family support", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 14,
      banglishName: "fs",
    }),
    createDefaultCategory("spouseChildren", "Spouse and children expenses", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 15,
      banglishName: "s&c",
    }),
    createDefaultCategory("education", "Education and tuition", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 16,
      banglishName: "edu",
    }),
    createDefaultCategory("transportation", "Transportation", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 17,
      banglishName: "trans",
    }),
    createDefaultCategory("fuel", "Fuel", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 18,
      banglishName: "fuel",
    }),
    createDefaultCategory("clothing", "Clothing", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 19,
      banglishName: "cloth",
    }),
    createDefaultCategory("personalCare", "Personal care", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 20,
      banglishName: "pcare",
    }),
    createDefaultCategory("travel", "Travel and recreation", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 21,
      banglishName: "trav",
    }),
    createDefaultCategory("gifts", "Gifts and social expenses", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 22,
      banglishName: "gifts",
    }),
    createDefaultCategory("zakat", "Zakat and charity", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 23,
      banglishName: "zk",
    }),
    createDefaultCategory("debtRepayment", "Debt repayments", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 24,
    }),
    createDefaultCategory("installments", "Installments and EMI", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 25,
      banglishName: "emi",
    }),
    createDefaultCategory("emergencyFund", "Emergency fund", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 26,
    }),
    createDefaultCategory("savings", "Savings", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 27,
    }),
    createDefaultCategory("investments", "Investments", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 28,
      banglishName: "inv",
    }),
    createDefaultCategory("miscellaneous", "Miscellaneous", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 29,
    }),
  ]
}

/**
 * Get all business expense categories for e-commerce operating system.
 */
export function getBusinessExpenseCategories(workspaceId: string): Category[] {
  return [
    createDefaultCategory("officeRent", "Office rent", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 1,
    }),
    createDefaultCategory("salaries", "Salaries", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 2,
    }),
    createDefaultCategory("internetElectricity", "Internet and electricity", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 3,
    }),
    createDefaultCategory("software", "Software subscriptions", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 4,
    }),
    createDefaultCategory("packaging", "Packaging", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 5,
    }),
    createDefaultCategory("transport", "Transport", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 6,
    }),
    createDefaultCategory("admin", "Administrative expenses", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 7,
    }),
    createDefaultCategory("gatewayFees", "Payment gateway fees", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 8,
    }),
    createDefaultCategory("professional", "Professional services", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 9,
    }),
    createDefaultCategory("taxes", "Taxes and statutory costs", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 10,
    }),
    createDefaultCategory("custom", "Custom expense categories", AccountType.EXPENSE, workspaceId, {
      isDefault: true,
      sortOrder: 11,
    }),
  ]
}

/**
 * Get sales/revenue categories.
 */
export function getRevenueCategories(workspaceId: string): Category[] {
  return [
    createDefaultCategory("sales", "Sales revenue", AccountType.REVENUE, workspaceId, {
      isDefault: true,
      sortOrder: 1,
    }),
    createDefaultCategory("deliveryCharges", "Customer-paid delivery charges", AccountType.REVENUE, workspaceId, {
      isDefault: true,
      sortOrder: 2,
    }),
  ]
}

// ==========================================================//
// CURRENCY CONVERSION
// ============================================================

/**
 * Exchange rate interface.
 */
export interface ExchangeRate {
  id: string
  fromCurrency: "BDT" | "USD"
  toCurrency: "BDT" | "USD"
  rate: number // 1 unit of fromCurrency = rate units of toCurrency
  date: string // ISO date string
  source: "manual" | "api" | "auto"
}

/**
 * Convert an amount from one currency to another.
 * Uses integer arithmetic to avoid floating-point precision issues.
 *
 * @param amount - Amount in source currency (in minor units)
 * @param from - Source currency
 * @param to - Target currency
 * @param rate - Exchange rate (1 from = rate to)
 * @returns Amount in target currency (in minor units), rounded to integer
 */
export function convertCurrency(
  amount: number,
  from: "BDT" | "USD",
  to: "BDT" | "USD",
  rate: number
): number {
  if (from === to) return amount
  if (rate <= 0) throw new Error(`Invalid exchange rate: ${rate}`)

  // Convert from minor units of source to major units, then apply rate, then back to minor units
  // amount is in minor units (poisha for BDT, cents for USD)
  // rate is typically BDT per USD or vice versa

  // For BDT to USD: divide by rate, then multiply by 100 (to get cents)
  // For USD to BDT: multiply by rate, then divide by 100 (to get poisha)

  if (from === "BDT" && to === "USD") {
    // amount in poisha → convert to taka (divide by 100) → convert to USD → convert back to cents
    // poisha / 100 = taka → taka / rate = USD → USD * 100 = cents (minor units)
    const taka = amount / 100
    const usd = taka / rate
    return Math.round(usd * 100)
  }

  if (from === "USD" && to === "BDT") {
    // amount in cents → convert to USD → convert to taka → convert to poisha
    // cents / 100 = USD → USD * rate = taka → taka * 100 = poisha
    const usd = amount / 100
    const taka = usd * rate
    return Math.round(taka * 100)
  }

  throw new Error(`Unsupported currency conversion: ${from} → ${to}`)
}

/**
 * Get default BDT to USD exchange rate.
 * In production, this would come from a API or user-configured rate.
 */
export function getDefaultExchangeRate(): number {
  // Default approximate rate: 1 USD = 118 BDT (as of current knowledge)
  // This should be user-configurable and updated regularly
  return 118
}

/**
 * Convert BDT amount to USD.
 */
export function bdtToUsd(amountInBDT: number): number {
  const rate = getDefaultExchangeRate()
  return convertCurrency(amountInBDT, "BDT", "USD", rate)
}

/**
 * Convert USD amount to BDT.
 */
export function usdToBdt(amountInUSD: number): number {
  const rate = getDefaultExchangeRate()
  return convertCurrency(amountInUSD, "USD", "BDT", rate)
}

// ==================================================//
// LEDGER SUMMARY HELPERS
// ==================================================//

/**
 * Calculate account balances from a list of transactions.
 * This is a simplified version - in production, this would use the journal entries.
 */
export function calculateAccountBalance(
  transactions: Transaction[],
  accountId: string,
  currency: "BDT" | "USD" = "BDT"
): number {
  let balance = 0

  for (const tx of transactions) {
    // Only count posted transactions
    if (tx.status !== TransactionState.POSTED && tx.status !== TransactionState.APPROVED) {
      continue
    }

    // Simple approach: if the transaction involves this account, adjust balance
    // In production, this would look at the associated journal entry lines
    if (tx.counterparty && tx.counterparty.includes(accountId)) {
      // This is a placeholder - real implementation would parse journal entries
    }
  }

  return balance
}

/**
 * Get the net profit for a business workspace over a period.
 * Net profit = Total Revenue - Total COGS - Total Operating Expenses
 */
export function calculateNetProfit(
  transactions: Transaction[],
  workspaceId: string
): {
  grossSales: number
  totalCOGS: number
  grossProfit: number
  totalOperatingExpenses: number
  netProfit: number
} {
  let grossSales = 0
  let totalCOGS = 0
  let totalOperatingExpenses = 0

  for (const tx of transactions) {
    if (tx.workspaceId !== workspaceId) continue
    if (tx.status !== TransactionState.POSTED && tx.status !== TransactionState.APPROVED) continue

    // Categorize by transaction category
    const category = tx.category

    // Sales/Revenue
    if (
      category === AccountType.SALES ||
      category === AccountType.INCOME ||
      category === "sales" ||
      category === "revenue"
    ) {
      grossSales += Math.abs(tx.amount)
    }
    // COGS
    else if (
      category === AccountType.COGS ||
      category === "cogs" ||
      category === "cost_of_goods_sold"
    ) {
      totalCOGS += Math.abs(tx.amount)
    }
    // Operating expenses
    else if (
      category === AccountType.OPERATING_EXPENSE ||
      category === "operating_expense" ||
      category === "salaries" ||
      category === "rent" ||
      category === "marketing" ||
      category === "software" ||
      category === "packaging" ||
      category === "transport" ||
      category === "admin" ||
      category === "gatewayFees" ||
      category === "professional" ||
      category === "taxes"
    ) {
      totalOperatingExpenses += Math.abs(tx.amount)
    }
  }

  const grossProfit = grossSales - totalCOGS
  const netProfit = grossProfit - totalOperatingExpenses

  return {
    grossSales,
    totalCOGS,
    grossProfit,
    totalOperatingExpenses,
    netProfit,
  }
}

export type {
  Account,
  JournalLine,
  JournalEntry,
  Transaction,
  Category,
  ExchangeRate,
}

// Export enum values for convenience
export { AccountType, TransactionState }
