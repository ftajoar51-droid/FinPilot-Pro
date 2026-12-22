/**
 * FinPilot AI - AI Agent Speech Integration
 *
 * This module integrates the speech-to-text service with the FinBot AI agent,
 * enabling voice-based financial transaction processing in Bengali, English,
 * and Banglish languages. All AI-suggested transactions pass through the same
 * validation as manual entries per the project's safety rules.
 */

import { FinBotSpeechIntegration, TranscriptionResult } from "./speech-service"
import {
  createTransaction,
  classifyIntent,
  parseCurrencyFromText,
  parseMultilingualTransaction,
  executeCreateTransaction,
  executeBalanceQuery,
  executeProfitLossQuery,
  executeCashFlowQuery,
  executeBudgetCheck,
  executeReverseTransaction,
  executeExchangeRateQuery,
  executeCategorySuggestion,
  type TransactionCreateInput,
  type IntentType,
} from "./ai-agent"

// ============================================================
// SPEECH-TO-FINBOT PIPELINE
// ============================================================

/**
 * Processes speech input through the complete FinBot pipeline:
 * 1. Speech recognition → 2. Language detection → 3. Intent classification →
 * 4. Entity extraction → 5. Safe transaction creation (with full validation)
 */
export class SpeechToFinBotPipeline {
  /** The speech service instance */
  private speechService: FinBotSpeechIntegration
  /** Whether the pipeline is active */
  private isActive: boolean = false
  /** Current workspace ID for transaction processing */
  private workspaceId: string = "personal-default"
  /** Current user ID for transaction processing */
  private userId: string = "user-default"

  /**
   * Create a new SpeechToFinBotPipeline.
   * @param speechService - The speech service to use
   * @param workspaceId - The workspace ID (personal-XXX or business-XXX)
   * @param userId - The user ID
   */
  constructor(
    speechService: FinBotSpeechIntegration,
    workspaceId: string = "personal-default",
    userId: string = "user-default"
  ) {
    this.speechService = speechService
    this.workspaceId = workspaceId
    this.userId = userId
  }

  /**
   * Initialize the pipeline, setting up all callbacks and event handlers.
   */
  initialize(): void {
    this.speechService.onTransaction((parsedResult) => {
      this.handleParsedTransaction(parsedResult)
    })

    this.speechService.onTranscription((text, language) => {
      this.handleRawTranscription(text, language)
    })
  }

  /**
   * Start the speech-to-FinBot pipeline.
   * Begins listening for speech input and processes it through FinBot.
   */
  async start(): Promise<void> {
    if (this.isActive) {
      return // Already active
    }

    await this.speechService.startListening()
    this.isActive = true
    console.log("Speech-to-FinBot pipeline started")
  }

  /**
   * Stop the speech-to-FinBot pipeline.
   */
  async stop(): Promise<void> {
    if (!this.isActive) {
      return // Not active
    }

    await this.speechService.stopListening()
    this.isActive = false
    console.log("Speech-to-FinBot pipeline stopped")
  }

  /**
   * Check if the pipeline is currently active/listening.
   */
  isPipelineActive(): boolean {
    return this.isActive
  }

  /**
   * Handle a parsed transaction result from FinBot.
   * This is the core integration point where speech input becomes a transaction.
   */
  private handleParsedTransaction(parsed: any): void {
    const { intent, entities, confidence } = parsed

    console.log("FinBot parsed transaction:", { intent, entities, confidence })

    // Validate confidence threshold
    const minConfidence = 0.5
    if (confidence < minConfidence) {
      console.warn(
        `FinBot confidence too low (${confidence.toFixed(2)} < ${minConfidence}). ` +
          "Transaction not processed. Please clarify or repeat."
      )
      return
    }

    // Execute the appropriate FinBot action based on intent
    this.executeFinBotAction(intent, entities, confidence)
  }

  /**
   * Execute the appropriate FinBot action based on the classified intent.
   */
  private async executeFinBotAction(
    intent: string,
    entities: Record<string, any>,
    confidence: number
  ): Promise<void> {
    switch (intent) {
      case "create_transaction": {
        await this.handleCreateTransaction(entities, confidence)
        break
      }
      case "balance_query": {
        await this.handleBalanceQuery(entities, confidence)
        break
      }
      case "profit_loss_query": {
        await this.handleProfitLossQuery(entities, confidence)
        break
      }
      case "cash_flow_query": {
        await this.handleCashFlowQuery(entities, confidence)
        break
      }
      case "budget_check": {
        await this.handleBudgetCheck(entities, confidence)
        break
      }
      case "reverse_transaction": {
        await this.handleReverseTransaction(entities, confidence)
        break
      }
      case "exchange_rate_query": {
        await this.handleExchangeRateQuery(entities, confidence)
        break
      }
      case "category_suggestion": {
        await this.handleCategorySuggestion(entities, confidence)
        break
      }
      default: {
        console.warn(`Unknown FinBot intent: ${intent}`)
        // Could ask for clarification
        break
      }
    }
  }

  /**
   * Handle create transaction intent from speech input.
   */
  private async handleCreateTransaction(
    entities: Record<string, any>,
    confidence: number
  ): Promise<void> {
    const { amount, currency, category, subcategory, description } = entities

    // Validate required fields
    if (amount === undefined || amount === null) {
      console.error("No amount specified in transaction")
      return
    }

    if (!category) {
      // Get category suggestion from FinBot
      const suggestion = await executeCategorySuggestion(
        this.workspaceId,
        amount,
        currency,
        this.userId
      )
      console.log("Category suggestion from FinBot:", suggestion)
      // Could ask user to confirm category
      return
    }

    // Create the transaction input
    const transactionInput: TransactionCreateInput = {
      workspaceId: this.workspaceId,
      userId: this.userId,
      date: new Date().toISOString().split("T")[0],
      postingDate: new Date().toISOString().split("T")[0],
      description: description || "Voice-recorded transaction",
      category,
      subcategory,
      currency: currency || "BDT",
      amount,
      source: "ai",
    }

    // Execute the create transaction through FinBot's safe pipeline
    try {
      const result = await executeCreateTransaction(transactionInput)

      if (result.success) {
        console.log("✅ FinBot-created transaction:", result.transaction)
        // In a real UI, this would be shown to the user for review/approval
        // before posting (per the accounting rules: draft → pending_review → approved → posted)
      } else {
        console.error("❌ FinBot transaction failed:", result.error)
        // Surface error to user
      }
    } catch (error) {
      console.error("❌ Exception during FinBot transaction creation:", error)
    }
  }

  /**
   * Handle balance query intent from speech input.
   */
  private async handleBalanceQuery(
    entities: Record<string, any>,
    confidence: number
  ): Promise<void> {
    // Query the balance for the user's accounts
    const accountType = entities.accountType || "cash"

    const result = await executeBalanceQuery(this.workspaceId, accountType)

    console.log("FinBot balance query result:", result)

    // In a real UI, this would display the balance to the user
    // e.g., "Your current BDT balance is ৳25,000"
  }

  /**
   * Handle profit/loss query intent from speech input.
   */
  private async handleProfitLossQuery(
    entities: Record<string, any>,
    confidence: number
  ): Promise<void> {
    const result = await executeProfitLossQuery(this.workspaceId)

    console.log("FinBot profit/loss query result:", result)

    // In a real UI, this would display profit/loss summary
    // e.g., "This month's net profit: ৳15,000"
  }

  /**
   * Handle cash flow query intent from speech input.
   */
  private async handleCashFlowQuery(
    entities: Record<string, any>,
    confidence: number
  ): Promise<void> {
    const result = await executeCashFlowQuery(this.workspaceId)

    console.log("FinBot cash flow query result:", result)

    // In a real UI, this would display cash flow summary
  }

  /**
   * Handle budget check intent from speech input.
   */
  private async handleBudgetCheck(
    entities: Record<string, any>,
    confidence: number
  ): Promise<void> {
    const { category } = entities

    if (!category) {
      console.error("No category specified for budget check")
      return
    }

    const result = await executeBudgetCheck(
      this.workspaceId,
      category,
      this.userId
    )

    console.log("FinBot budget check result:", result)

    // In a real UI, this would show budget status
    // e.g., "You've spent ৳8,000 of your ৳10,000 grocery budget this month"
  }

  /**
   * Handle reverse transaction intent from speech input.
   */
  private async handleReverseTransaction(
    entities: Record<string, any>,
    confidence: number
  ): Promise<void> {
    const { transactionId } = entities

    if (!transactionId) {
      console.error("No transaction ID specified for reversal")
      return
    }

    // Get the transaction details first (in a real system)
    // Then execute the reversal with proper audit trail
    const result = await executeReverseTransaction(
      this.workspaceId,
      transactionId,
      this.userId,
      "Voice-initiated reversal"
    )

    console.log("FinBot reversal result:", result)

    // In a real UI, this would show the reversal confirmation
    // with the original transaction preserved for audit purposes
  }

  /**
   * Handle exchange rate query intent from speech input.
   */
  private async handleExchangeRateQuery(
    entities: Record<string, any>,
    confidence: number
  ): Promise<void> {
    const { amount, fromCurrency, toCurrency } = entities

    if (!amount || !fromCurrency || !toCurrency) {
      console.error("Incomplete exchange rate query parameters")
      return
    }

    const result = await executeExchangeRateQuery(
      this.workspaceId,
      amount,
      fromCurrency,
      toCurrency
    )

    console.log("FinBot exchange rate query result:", result)

    // In a real UI, this would display the converted amount
    // e.g., "100 USD = ৳11,800 BDT"
  }

  /**
   * Handle category suggestion intent from speech input.
   */
  private async handleCategorySuggestion(
    entities: Record<string, any>,
    confidence: number
  ): Promise<void> {
    const { amount, currency } = entities

    if (amount === undefined || amount === null) {
      console.error("No amount specified for category suggestion")
      return
    }

    const result = await executeCategorySuggestion(
      this.workspaceId,
      amount,
      currency || "BDT",
      this.userId
    )

    console.log("FinBot category suggestion result:", result)

    // In a real UI, this would show suggested categories
    // e.g., "Based on ৳5,000, I suggest: Grocery, Transportation, or Miscellaneous"
  }

  /**
   * Handle raw transcription text for debugging or fallback processing.
   */
  private handleRawTranscription(text: string, language: string): void {
    console.log(`Speech transcription [${language}]: "${text}"`)

    // Could surface to user for verification
    // or use as fallback when confidence is low
  }
}

// ============================================================
// EXPORT CONVENIENCE FUNCTIONS
// ============================================================

/**
 * Create a SpeechToFinBotPipeline with default configuration.
 * Sets up the full integration between speech recognition and FinBot.
 */
export function createSpeechToFinBotPipeline(
  workspaceId: string = "personal-default",
  userId: string = "user-default"
): SpeechToFinBotPipeline {
  // Create the speech service optimized for FinPilot AI
  const speechService = new (await import("./speech-service")).FinBotSpeechIntegration(
    new (await import("./speech-service")).createFinPilotSpeechService({
      languageHint: "en", // Auto-detect Banglish/Bengali/English
      continuous: false,
      interimResults: true,
    })
  )

  // Create the pipeline connecting speech to FinBot
  const pipeline = new SpeechToFinBotPipeline(speechService, workspaceId, userId)
  pipeline.initialize()

  return pipeline
}

/**
 * Process a speech transcript string through FinBot's financial parsing.
 * Convenience function for one-off processing without starting a pipeline.
 */
export async function processSpeechThroughFinBot(
  text: string,
  workspaceId: string = "personal-default",
  userId: string = "user-default"
): Promise<{
  intent: string
  entities: Record<string, any>
  confidence: number
  transactionInput?: any
}> {
  // Parse the speech text using FinBot's multilingual parser
  const parsed = parseMultilingualTransaction(text, workspaceId)

  // Execute the appropriate action
  let transactionInput: any = undefined

  switch (parsed.intent) {
    case "create_transaction": {
      transactionInput = {
        workspaceId,
        userId,
        date: new Date().toISOString().split("T")[0],
        postingDate: new Date().toISOString().split("T")[0],
        description: text,
        category: parsed.entities.category,
        subcategory: parsed.entities.subcategory,
        currency: parsed.entities.currency || "BDT",
        amount: parsed.entities.amount,
        source: "ai",
      }
      break
    }
    default:
      break
  }

  return {
    intent: parsed.intent,
    entities: parsed.entities,
    confidence: parsed.confidence,
    transactionInput,
  }
}