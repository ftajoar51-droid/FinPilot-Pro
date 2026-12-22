/**
 * FinPilot AI - AI Agent (FinBot)
 * 
 * Multilingual text parsing, intent classification, entity extraction,
 * and safe accounting tool execution for Bengali/English/Banglish financial transactions.
 */

import { 
  AccountType, 
  TransactionState, 
  JournalLine, 
  JournalEntry, 
  Transaction, 
  Category, 
  ExchangeRate,
  createJournalEntry,
  journalLineDebit,
  journalLineCredit,
  approveTransaction,
  postTransaction,
  reverseTransaction,
  convertCurrency,
  bdtToUsd,
  usdToBdt,
  getDefaultExchangeRate,
  getPersonalExpenseCategories,
  getBusinessExpenseCategories,
  getRevenueCategories,
  calculateNetProfit,
  isBalanced
} from "./accounting"

// ============================================================
// MULTILINGUAL TEXT PARSING
// ============================================================

/**
 * Language detection results
 */
export type Language = "bn" | "en" | "banglish"

/**
 * Detect the language of the input text.
 * Bengali: contains Bengali script (উয় ahol)
 * English: Latin alphabet with standard grammar
 * Banglish: Romanized Bengali (e.g., "taka", "paise", "grc")
 */
export function detectLanguage(text: string): Language {
  // Check for Bengali script (Unicode range \u0980-\u09FF)
  const bengaliScriptRegex = /[\u0980-\u09FF]/
  if (bengaliScriptRegex.test(text)) {
    return "bn"
  }

  // Check for Banglish patterns (common Banglish words/abbreviations)
  const banglishKeywords = /(taka|paise|bd|usd|grc|hse|elec|mobile|fuel|cloth|med|inv)/i
  if (banglishKeywords.test(text)) {
    return "banglish"
  }

  return "en"
}

/**
 * Parse currency amount from text in various languages.
 * Returns amount in minor currency units (poisha/cents).
 */
export function parseCurrencyFromText(
  text: string,
  language: Language
): { amount: number | null; currency: "BDT" | "USD" | null; rawAmount: string } {
  let rawAmount = ""
  let amountValue: number | null = null
  let currency: "BDT" | "USD" | null = null

  // Remove common currency keywords to extract the numeric value
  const textForNumber = text

  // Extract numbers (including decimals)
  const numberMatch = textForNumber.match(/[\d,(]+(\.\d+)?/)
  
  if (numberMatch) {
    rawAmount = numberMatch[0]
    // Convert to minor units
    const numValue = parseFloat(rawAmount.replace(/,/g, ""))
    
    if (!isNaN(numValue)) {
      amountValue = Math.round(numValue * 100) // Convert to minor units
    }
  }

  // Determine currency based on language and text patterns
  if (language === "bn") {
    // Bengali text - check for "টাকা" (taka) or "পেইস" (poisha)
    if (/[\u0980-\u09FF]/.test(text)) {
      const takaMatch = text.match(/টাকা|tk/i)
      const poishaMatch = text.match(/পেইস|poisha/i)
      if (takaMatch) currency = "BDT"
      else if (poishaMatch) currency = "BDT"
      else currency = "BDT" // Default to BDT for Bengali text
    }
  } else if (language === "banglish") {
    // Banglish - check for currency keywords
    const banglishCurrencyMap: Record<string, "BDT" | "USD"> = {
      taka: "BDT",
      tk: "BDT",
      usd: "USD",
      dollar: "USD",
      cent: "USD",
      poisha: "BDT",
    }
    
    for (const [keyword, curr] of Object.entries(banglishCurrencyMap)) {
      if (text.toLowerCase().includes(keyword)) {
        currency = curr
        break
      }
    }
    
    // Default: if no currency specified but amount exists, assume BDT for Bangladesh context
    if (!currency) currency = "BDT"
  } else {
    // English - check for USD or BDT
    const upperText = text.toUpperCase()
    if (upperText.includes("USD") || upperText.includes("$")) {
      currency = "USD"
    } else if (upperText.includes("BDT") || upperText.includes("Taka")) {
      currency = "BDT"
    } else {
      // Default based on context - assume BDT for Bangladesh fintech app
      currency = "BDT"
    }
  }

  return { amount: amountValue, currency, rawAmount }
}

/**
 * Parse transaction type from text.
 * Returns the transaction category and type.
 */
export function parseTransactionTypeFromText(
  text: string,
  language: Language
): { category: string | null; transactionType: "expense" | "revenue" | "transfer" | null; counterparty: string | null; referenceId: string | null; description: string } {
  const upperText = text.toUpperCase()
  let category: string | null = null
  let transactionType: "expense" | "revenue" | "transfer" | null = null
  let counterparty: string | null = null
  let referenceId: string | null = null
  let description = text.trim()

  // Banglish category abbreviations mapping
  const banglishCategoryMap: Record<string, string> = {
    grc: AccountType.EXPENSE,
    hse: AccountType.EXPENSE,
    elec: AccountType.EXPENSE,
    mobile: AccountType.EXPENSE,
    fuel: AccountType.EXPENSE,
    cloth: AccountType.EXPENSE,
    med: AccountType.EXPENSE,
    medicine: AccountType.EXPENSE,
    hosp: AccountType.EXPENSE,
    alw: AccountType.EXPENSE,
    fs: AccountType.EXPENSE,
    s&c: AccountType.EXPENSE,
    edu: AccountType.EXPENSE,
    trans: AccountType.EXPENSE,
    gifts: AccountType.EXPENSE,
    zk: AccountType.EXPENSE,
    emi: AccountType.EXPENSE,
    inv: AccountType.EXPENSE,
    misc: AccountType.EXPENSE,
    sales: AccountType.SALES,
    revenue: AccountType.REVENUE,
    income: AccountType.INCOME,
  }

  // Check for Banglish categories
  for (const [abbr, cat] of Object.entries(banglishCategoryMap)) {
    if (upperText.includes(abbr)) {
      category = cat
      break
    }
  }

  // Check for Bengali category keywords
  if (!category) {
    const bengaliCategories: Record<string, string> = {
      "ব multe": AccountType.EXPENSE,
      "খাবার": AccountType.EXPENSE, // food
      "ভাত": AccountType.EXPENSE, // rice
      "ধোপায়াল": AccountType.EXPENSE, // shop
      "চাহা": AccountType.EXPENSE, // tea
      "যা": AccountType.EXPENSE, // cloth
      "দাওয়া": AccountType.EXPENSE, // medicine
      "ব armon": AccountType.EXPENSE, // hospital
      "শিক্ষা": AccountType.EXPENSE, // education
      "যানচলা": AccountType.EXPENSE, // transportation
      "ইটাল": AccountType.EXPENSE, // travel
      "হাদি": AccountType.EXPENSE, // gift
      "দয়া": AccountType.EXPENSE, // charity/zakat
      "deb": AccountType.EXPENSE, // debt
      "emi": AccountType.EXPENSE, // installments
      "bachat": AccountType.EXPENSE, // savings
      "inves": AccountType.EXPENSE, // investments
      "বান্ধব": AccountType.EXPENSE, // friend
      "পারিবার": AccountType.EXPENSE, // family
      "কম্বন": AccountType.EXPENSE, // wedding
      "বিবাহ": AccountType.EXPENSE, // marriage
      "জমা": AccountType.EXPENSE, // rent
    }
    
    for (const [bnKeyword, cat] of Object.entries(bengaliCategories)) {
      if (text.includes(bnKeyword)) {
        category = cat
        break
      }
    }
  }

  // Check for English categories
  if (!category) {
    const englishCategories: Record<string, string> = {
      groceries: AccountType.EXPENSE,
      household: AccountType.EXPENSE,
      rent: AccountType.EXPENSE,
      maintenance: AccountType.EXPENSE,
      electricity: AccountType.EXPENSE,
      gas: AccountType.EXPENSE,
      water: AccountType.EXPENSE,
      internet: AccountType.EXPENSE,
      medical: AccountType.EXPENSE,
      medication: AccountType.EXPENSE,
      transportation: AccountType.EXPENSE,
      fuel: AccountType.EXPENSE,
      clothing: AccountType.EXPENSE,
      personal: AccountType.EXPENSE,
      education: AccountType.EXPENSE,
      travel: AccountType.EXPENSE,
      gifts: AccountType.EXPENSE,
      charity: AccountType.EXPENSE,
      debt: AccountType.EXPENSE,
      installments: AccountType.EXPENSE,
      savings: AccountType.EXPENSE,
      investments: AccountType.EXPENSE,
      miscellaneous: AccountType.EXPENSE,
      sales: AccountType.SALES,
      revenue: AccountType.REVENUE,
      income: AccountType.INCOME,
      delivery: AccountType.REVENUE,
      order: AccountType.REVENUE,
    }
    
    for (const [engKeyword, cat] of Object.entries(englishCategories)) {
      if (upperText.includes(engKeyword)) {
        category = cat
        break
      }
    }
  }

  // Determine transaction type
  if (category === AccountType.SALES || category === AccountType.REVENUE || category === AccountType.INCOME) {
    transactionType = "revenue"
  } else if (category && category.startsWith("expense")) {
    transactionType = "expense"
  } else {
    transactionType = "transfer" // default
  }

  // Extract counterparty (person, vendor, client name)
  // Common patterns: "from X", "to X", "vendor: X", "Pathao", "Uber", etc.
  const counterpartyPatterns = [
    /from\s+([a-zA-Z\u0980-\u09FF\s]+)/i,
    /to\s+([a-zA-Z\u0980-\u09FF\s]+)/i,
    /vendor[:\s]+([a-zA-Z\u0980-\u09FF\s]+)/i,
    /client[:\s]+([a-zA-Z\u0980-\u09FF\s]+)/i,
    /pathao|patha[o|i]/i,
    /uber|ubar/i,
    /bkash|bKash|bKash/i,
    /nagad|nAgad/i,
  ]
  
  for (const pattern of counterpartyPatterns) {
    const match = text.match(pattern)
    if (match && match[1]) {
      counterparty = match[1].trim()
      break
    }
  }

  // Extract reference number (receipt ID, invoice number, order number)
  const referencePatterns = [
    /receipt[:\s]*([a-zA-Z0-9]+)/i,
    /invoice[:\s]*([a-zA-Z0-9]+)/i,
    /order[:\s]*([a-zA-Z0-9]+)/i,
    /ref[:\s]*([a-zA-Z0-9]+)/i,
    /nomber[:\s]*([a-zA-Z0-9]+)/i, // Bangla spelling variation
    /number[:\s]*([a-zA-Z0-9]+)/i,
  ]
  
  for (const pattern of referencePatterns) {
    const match = text.match(pattern)
    if (match && match[1]) {
      referenceId = match[1].trim()
      break
    }
  }

  return { category, transactionType, counterparty, referenceId, description }
}

/**
 * Full multilingual transaction parsing.
 * Takes raw user input and returns parsed entities.
 */
export function parseMultilingualTransaction(
  userInput: string
) {
  const language = detectLanguage(userInput)
  const { amount, currency, rawAmount } = parseCurrencyFromText(userInput, language)
  const { category, transactionType, counterparty, referenceId, description } = 
    parseTransactionTypeFromText(userInput, language)

  return {
    language,
    amount,
    currency,
    rawAmount,
    category,
    transactionType,
    counterparty,
    referenceId,
    description,
  }
}

// ============================================================
// INTENT CLASSIFICATION
// ============================================================

/**
 * Intent classification result
 */
export type AgentIntent =
  | "CREATE_TRANSACTION"
  | "CATEGORY_SUGGESTION"
  | "BALANCE_QUERY"
  | "PROFIT_LOSS"
  | "CASH_FLOW"
  | "BUDGET_CHECK"
  | "REVERSE_TRANSACTION"
  | "EXCHANGE_RATE_QUERY"

/**
 * Classify the intent of the user's message.
 * Returns the primary intent, confidence score, and extracted entities.
 */
export function classifyIntent(
  userInput: string,
  workspaceId: string,
  accountMap: Map<string, Account> = new Map(),
  categoryMap: Map<string, Category> = new Map()
): {
  intent: AgentIntent
  confidence: number
  entities: {
    amount: number | null
    currency: "BDT" | "USD" | null
    category: string | null
    counterparty: string | null
    date: string | null
    reference_id: string | null
    description: string
    subcategory: string | null
  }
  warning: string | null
  requiresConfirmation: boolean
} {
  const parsed = parseMultilingualTransaction(userInput)
  const language = parsed.language
  
  // Initialize entities
  let entities = {
    amount: parsed.amount,
    currency: parsed.currency,
    category: parsed.category,
    counterparty: parsed.counterparty,
    date: null,
    reference_id: parsed.referenceId,
    description: parsed.description,
    subcategory: null,
  }

  // Extract date if present
  const dateMatch = userInput.match(/\d{1,2}[\/\-\]\d{1,2}[\/\-\]\d{2,4}/)
  if (dateMatch) {
    entities.date = dateMatch[0]
  }

  // Determine intent based on parsed data and context
  let intent: AgentIntent = "CATEGORY_SUGGESTION"
  let confidence = 0.5
  let warning: string | null = null
  let requiresConfirmation = true

  // --- CREATE_TRANSACTION ---
  // If we have a clear amount and category, this is likely a transaction creation
  const hasAmount = parsed.amount !== null && parsed.amount > 0
  const hasClearCategory = parsed.category !== null && parsed.category !== AccountType.EXPENSE_MISPLACED
  
  // Revenue detection
  const isRevenue = parsed.category === AccountType.SALES || 
                    parsed.category === AccountType.REVENUE || 
                    parsed.category === AccountType.INCOME ||
                    language === "en" && (userInput.toLowerCase().includes("sold") || userInput.toLowerCase().includes("sale") || userInput.toLowerCase().includes("revenue")))
  
  // Expense detection  
  const isExpense = parsed.category === AccountType.EXPENSE || 
                    (parsed.category && parsed.category !== AccountType.EXPENSE_MISPLACED && parsed.category !== null)
  
  // If we have amount + category, prioritize CREATE_TRANSACTION
  if (hasAmount && hasClearCategory) {
    if (isRevenue) {
      intent = "CREATE_TRANSACTION"
      confidence = 0.85
    } else if (isExpense) {
      intent = "CREATE_TRANSACTION"
      confidence = 0.8
    }
  }

  // --- CATEGORY_SUGGESTION ---
  // If no clear category but user is talking about expenses/revenue
  if (!hasClearCategory && (isExpense || isRevenue || hasAmount)) {
    intent = "CATEGORY_SUGGESTION"
    confidence = 0.6
  }

  // --- BALANCE_QUERY ---
  const balanceQueries = ["balance", "balance check", "how much", "current balance", "available"]
  if (balanceQueries.some(q => userInput.toLowerCase().includes(q))) {
    intent = "BALANCE_QUERY"
    confidence = 0.7
    requiresConfirmation = false
  }

  // --- PROFIT_LOSS ---
  const profitLossQueries = ["profit", "loss", "earnings", "income", "how much profit"]
  if (profitLossQueries.some(q => userInput.toLowerCase().includes(q))) {
    intent = "PROFIT_LOSS"
    confidence = 0.75
    requiresConfirmation = false
  }

  // --- CASH_FLOW ---
  const cashFlowQueries = ["cash flow", "cashflow", "liquidity", "available cash"]
  if (cashFlowQueries.some(q => userInput.toLowerCase().includes(q))) {
    intent = "CASH_FLOW"
    confidence = 0.7
    requiresConfirmation = false
  }

  // --- BUDGET_CHECK ---
  const budgetQueries = ["budget", "budget check", "vs budget", "budget vs"]
  if (budgetQueries.some(q => userInput.toLowerCase().includes(q))) {
    intent = "BUDGET_CHECK"
    confidence = 0.7
    requiresConfirmation = false
  }

  // --- REVERSE_TRANSACTION ---
  const reverseQueries = ["reverse", "undo", "cancel", "correct", "fix mistake"]
  if (reverseQueries.some(q => userInput.toLowerCase().includes(q))) {
    intent = "REVERSE_TRANSACTION"
    confidence = 0.7
    requiresConfirmation = true
  }

  // --- EXCHANGE_RATE_QUERY ---
  const exchangeQueries = ["exchange rate", "convert", "usd to bdt", "bdt to usd", "currency conversion"]
  if (exchangeQueries.some(q => userInput.toLowerCase().includes(q))) {
    intent = "EXCHANGE_RATE_QUERY"
    confidence = 0.8
    requiresConfirmation = false
  }

  // Apply confidence scoring
  // High confidence: clear intent + all entities extracted
  // Medium confidence: intent clear, some entities need clarification
  // Low confidence: unclear - requires user input
  
  // Reduce confidence if missing key entities
  if (intent === "CREATE_TRANSACTION") {
    if (!hasAmount) {
      confidence = Math.max(0.3, confidence - 0.3)
      entities.amount = null // Will need user clarification
    }
    if (!hasClearCategory) {
      confidence = Math.max(0.3, confidence - 0.2)
      entities.category = null
    }
  }

  // Generate warnings for potential accounting issues
  if (intent === "CREATE_TRANSACTION" && hasAmount && hasClearCategory) {
    // Check for personal/business separation issues
    const isPersonalWorkspace = workspaceId.startsWith("personal-")
    const isBusinessWorkspace = workspaceId.startsWith("business-")
    
    if (isPersonalWorkspace && parsed.category === AccountType.BUSINESS_EXPENSE) {
      warning = "⚠️ Personal expense in personal workspace - reviewing business categorization"
    }
    
    if (isBusinessWorkspace && parsed.category === AccountType.PERSONAL_EXPENSE) {
      warning = "⚠️ Business expense in personal workspace - this should be classified as owner withdrawal"
    }
  }

  // Set requiresConfirmation based on intent and confidence
  if (intent === "CREATE_TRANSACTION" && confidence >= 0.7) {
    requiresConfirmation = true // Always require user approval for transactions
  } else if (intent === "REVERSE_TRANSACTION") {
    requiresConfirmation = true // Always require confirmation for reversals
  } else {
    requiresConfirmation = false // Queries don't need confirmation
  }

  return {
    intent,
    confidence,
    entities,
    warning,
    requiresConfirmation,
  }
}

// ============================================================
// SAFE ACCOUNTING TOOL EXECUTION
// ============================================================

/**
 * Execute a CREATE_TRANSACTION intent safely.
 * This follows the double-entry accounting rules and requires user confirmation.
 */
export function executeCreateTransaction(
  userInput: string,
  workspaceId: string,
  userId: string,
  accountMap: Map<string, Account>,
  categoryMap: Map<string, Category>
) {
  const classification = classifyIntent(userInput, workspaceId, accountMap, categoryMap)
  
  // If not a CREATE_TRANSACTION intent, return error
  if (classification.intent !== "CREATE_TRANSACTION") {
    return {
      success: false,
      error: `Intent is "${classification.intent}", not CREATE_TRANSACTION`,
      classification,
    }
  }
  
  const { entities, warning } = classification
  
  // Validate required entities
  if (!entities.amount || entities.amount <= 0) {
    return {
      success: false,
      error: "Invalid or missing amount. Please specify a valid amount.",
      classification,
    }
  }
  
  if (!entities.category) {
    return {
      success: false,
      error: "Invalid or missing category. Please specify a valid category.",
      classification,
    }
  }
  
  if (!entities.currency) {
    return {
      success: false,
      error: "Invalid or missing currency. Please specify BDT or USD.",
      classification,
    }
  }
  
  // Create the transaction using the accounting engine
  const transaction = createTransaction({
    workspaceId,
    userId,
    date: new Date().toISOString().split("T")[0],
    postingDate: new Date().toISOString().split("T")[0],
    description: entities.description || "Transaction via AI agent",
    category: entities.category,
    subcategory: entities.subcategory,
    currency: entities.currency,
    amount: entities.amount,
    counterparty: entities.counterparty,
    referenceId: entities.reference_id,
    source: "ai",
  })
  
  if (!transaction) {
    return {
      success: false,
      error: "Failed to create transaction. Please check the input and try again.",
      classification,
    }
  }
  
  // Attempt to approve the transaction (generates journal entry)
  const approvalResult = approveTransaction(transaction, accountMap, new Map())
  
  if (!approvalResult) {
    return {
      success: false,
      error: "Could not approve transaction. Account resolution failed. Manual accounting entry required.",
      classification,
    }
  }
  
  // Return the transaction with journal entry
  return {
    success: true,
    transaction: approvalResult.transaction,
    journalEntry: approvalResult.journalEntry,
    warning,
    requiresUserConfirmation: true, // Always require user approval
    classification,
  }
}

/**
 * Execute a BALANCE_QUERY intent.
 */
export function executeBalanceQuery(
  workspaceId: string,
  transactions: Transaction[]
) {
  const netProfit = calculateNetProfit(transactions, workspaceId)
  
  return {
    success: true,
    workspaceId,
    totalRevenue: netProfit.grossSales,
    totalExpenses: netProfit.totalOperatingExpenses,
    netProfit: netProfit.netProfit,
    grossProfit: netProfit.grossProfit,
    message: `Workspace ${workspaceId}: Total Revenue ৳${netProfit.grossSales}, Total Expenses ৳${netProfit.totalOperatingExpenses}, Net Profit ৳${netProfit.netProfit}`,
  }
}

/**
 * Execute a PROFIT_LOSS intent.
 */
export function executeProfitLossQuery(
  transactions: Transaction[],
  workspaceId: string
) {
  const netProfit = calculateNetProfit(transactions, workspaceId)
  
  return {
    success: true,
    workspaceId,
    grossSales: netProfit.grossSales,
    totalCOGS: netProfit.totalCOGS,
    grossProfit: netProfit.grossProfit,
    totalOperatingExpenses: netProfit.totalOperatingExpenses,
    netProfit: netProfit.netProfit,
    message: `Profit & Loss for ${workspaceId}: Gross Sales ৳${netProfit.grossSales}, COGS ৳${netProfit.totalCOGS}, Gross Profit ৳${netProfit.grossProfit}, Operating Expenses ৳${netProfit.totalOperatingExpenses}, Net Profit ৳${netProfit.netProfit}`,
  }
}

/**
 * Execute a CASH_FLOW intent.
 */
export function executeCashFlowQuery(
  transactions: Transaction[],
  workspaceId: string
) {
  // Calculate net change in cash from transactions
  let totalInflow = 0
  let totalOutflow = 0
  
  for (const tx of transactions) {
    if (tx.workspaceId !== workspaceId) continue
    if (tx.status !== TransactionState.POSTED && tx.status !== TransactionState.APPROVED) continue
    
    if (tx.currency === "BDT") {
      if (tx.category === AccountType.SALES || tx.category === AccountType.REVENUE || tx.category === AccountType.INCOME) {
        totalInflow += tx.amount
      } else {
        totalOutflow += tx.amount
      }
    }
  }
  
  const netCashFlow = totalInflow - totalOutflow
  
  return {
    success: true,
    workspaceId,
    totalInflow: totalInflow,
    totalOutflow: totalOutflow,
    netCashFlow: netCashFlow,
    message: `Cash Flow for ${workspaceId}: Inflow ৳${totalInflow}, Outflow ৳${totalOutflow}, Net Cash Flow ৳${netCashFlow}`,
  }
}

/**
 * Execute a BUDGET_CHECK intent.
 */
export function executeBudgetCheck(
  transactions: Transaction[],
  workspaceId: string,
  budgetLimits: Map<string, number> = new Map()
) {
  // Calculate actual spending by category
  let actualSpending = 0
  let totalBudget = 0
  const categorySpending: Map<string, number> = new Map()
  
  for (const tx of transactions) {
    if (tx.workspaceId !== workspaceId) continue
    if (tx.status !== TransactionState.POSTED && tx.status !== TransactionState.APPROVED) continue
    if (tx.category.startsWith("expense") || tx.category === AccountType.EXPENSE) {
      actualSpending += tx.amount
      const category = tx.category
      categorySpending.set(category, (categorySpending.get(category) || 0) + tx.amount)
    }
  }
  
  // Check budget limits if provided
  for (const [category, limit] of budgetLimits) {
    const spent = categorySpending.get(category) || 0
    totalBudget += limit
    // Could add budget variance analysis here
  }
  
  const budgetRemaining = totalBudget - actualSpending
  
  return {
    success: true,
    workspaceId,
    actualSpending,
    totalBudget: totalBudget || 0,
    budgetRemaining,
    categorySpending: Object.fromEntries(categorySpending),
    message: `Budget Check for ${workspaceId}: Actual Spending ৳${actualSpending}, Budget ৳${totalBudget}, Remaining ৳${budgetRemaining}`,
  }
}

/**
 * Execute a REVERSE_TRANSACTION intent.
 */
export function executeReverseTransaction(
  transactionId: string,
  transactions: Transaction[],
  accounts: Map<string, Account>,
  userId: string,
  reason: string
) {
  // Find the transaction
  const transaction = transactions.find(tx => tx.id === transactionId)
  
  if (!transaction) {
    return {
      success: false,
      error: `Transaction ${transactionId} not found`,
    }
  }
  
  // Check if it's posted (can only reverse posted transactions)
  if (transaction.status !== TransactionState.POSTED) {
    return {
      success: false,
      error: `Cannot reverse transaction ${transactionId}: status is ${transaction.status}. Only posted transactions can be reversed.`,
    }
  }
  
  // Execute reversal
  const reversalResult = reverseTransaction(transaction, accounts, userId, reason)
  
  if (!reversalResult) {
    return {
      success: false,
      error: "Failed to reverse transaction. Please try again.",
    }
  }
  
  return {
    success: true,
    reversedTransaction: reversalResult.reversedTransaction,
    reversingEntry: reversalResult.reversingEntry,
    originalTransaction: reversalResult.originalTransaction,
    message: `Transaction ${transactionId} reversed successfully. Reason: ${reason}`,
  }
}

/**
 * Execute an EXCHANGE_RATE_QUERY intent.
 */
export function executeExchangeRateQuery(
  fromCurrency: "BDT" | "USD",
  amount: number,
  toCurrency: "BDT" | "USD" = "BDT"
) {
  const rate = getDefaultExchangeRate()
  const convertedAmount = convertCurrency(amount, fromCurrency, toCurrency, rate)
  
  const fromLabel = fromCurrency === "BDT" ? "BDT" : "USD"
  const toLabel = toCurrency === "BDT" ? "BDT" : "USD"
  
  return {
    success: true,
    fromCurrency: fromLabel,
    toCurrency: toLabel,
    originalAmount: amount,
    originalAmountLabel: fromLabel,
    convertedAmount,
    exchangeRate: rate,
    message: `${amount} ${fromLabel} = ৳${convertedAmount} ${toLabel} (rate: 1 USD = ${rate} BDT)`,
  }
}

/**
 * Execute a CATEGORY_SUGGESTION intent.
 */
export function executeCategorySuggestion(
  userInput: string,
  workspaceId: string
) {
  const language = detectLanguage(userInput)
  const parsed = parseMultilingualTransaction(userInput)
  
  // Get relevant categories based on language and content
  let categories: Category[]
  
  const isPersonal = workspaceId.startsWith("personal-")
  
  if (isPersonal) {
    categories = getPersonalExpenseCategories(workspaceId)
  } else {
    categories = getBusinessExpenseCategories(workspaceId)
  }
  
  // Also check for revenue categories
  const revenueCategories = getRevenueCategories(workspaceId)
  
  // Find matching categories based on parsed input
  const matchedCategories = categories.filter(cat => {
    const catName = cat.bengaliName || cat.banglishName || cat.name
    const upperInput = userInput.toUpperCase()
    const upperName = (catName || "").toUpperCase()
    
    // Check for Banglish abbreviation match
    const banglishAbbrs = ["grc", "hse", "elec", "mobile", "fuel", "cloth", "med", "inv"]
    for (const abbr of banglishAbbrs) {
      if (upperInput.includes(abbr) && upperName.includes(abbr)) {
        return true
      }
    }
    
    // Check for keyword match
    const keywords = catName?.split(" ") || []
    return keywords.some(kw => upperInput.includes(kw.toUpperCase()))
  })
  
  // If no matches, return first few categories
  const resultCategories = matchedCategories.length > 0 ? matchedCategories : categories.slice(0, 5)
  
  return {
    success: true,
    categories: resultCategories,
    language,
    message: `Category suggestions for: ${userInput}`,
  }
}

// Export all main functions
export type {
  Language,
  AgentIntent,
  Category,
  ExchangeRate,
  Transaction,
  JournalEntry,
  JournalLine,
  Account,
  AccountType,
  TransactionState,
}

// Export utility types and functions for use by other modules
export {
  detectLanguage,
  parseMultilingualTransaction,
  classifyIntent,
  executeCreateTransaction,
  executeBalanceQuery,
  executeProfitLossQuery,
  executeCashFlowQuery,
  executeBudgetCheck,
  executeReverseTransaction,
  executeExchangeRateQuery,
  executeCategorySuggestion,
  parseCurrencyFromText,
  parseTransactionTypeFromText,
}