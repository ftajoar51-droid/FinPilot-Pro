/**
 * Speech-to-Text Service for FinPilot AI
 *
 * Provider-independent speech transcription adapter supporting:
 * - Web Speech API (browser-based)
 * - Fallback to simulated transcription for development
 * - Multilingual support: Bengali (bn-BD), English, Banglish
 * - Integration with FinBot for financial transactions
 */

// ============================================================
// SPEECH-TO-TEXT SERVICE INTERFACE
// ============================================================

/**
 * Represents a transcription result from the speech service.
 */
export interface TranscriptionResult {
  /** The transcribed text */
  text: string
  /** Confidence score (0.0 to 1.0), if available */
  confidence?: number
  /** Language code (e.g., "en-US", "bn-BD") */
  language?: string
  /** Whether the speech was final or interim */
  isFinal: boolean
}

/**
 * Options for configuring the speech service.
 */
export interface SpeechServiceOptions {
  /** Whether to continuous listen (for streaming transcription) */
  continuous?: boolean
  /** Whether to return interim results (final + interim) */
  interimResults?: boolean
  /** Language hint for recognition (e.g., "en", "bn") */
  languageHint?: "en" | "bn" | "banglish"
  /** Maximum duration in seconds before auto-stopping */
  maxDuration?: number
  /** Whether to suppress silent periods */
  silenceThreshold?: number
}

/**
 * Event emitter type for speech service callbacks.
 * Used for real-time transcription updates.
 */
type SpeechEventCallback = (result: TranscriptionResult) => void

// ============================================================
// SPEECH SERVICE BASE CLASS
// ============================================================

/**
 * Abstract base class for speech-to-text services.
 * Defines the interface that all speech providers must implement.
 */
export abstract class SpeechToTextService {
  /** Whether the service is currently listening */
  protected isListening: boolean = false
  /** Callbacks for transcription events */
  protected onResult: SpeechEventCallback | null = null
  protected onError: ((error: string) => void) | null = null
  protected onStatusChange: ((isListening: boolean) => void) | null = null
  /** Configuration options */
  protected options: SpeechServiceOptions

  constructor(options: SpeechServiceOptions = {}) {
    this.options = options
  }

  /** Start listening for speech input */
  abstract startListening(): Promise<void>

  /** Stop listening for speech input */
  abstract stopListening(): Promise<void>

  /** Check if the service is currently listening */
  isActive(): boolean {
    return this.isListening
  }

  /** Set the result callback */
  onResultCallback(callback: SpeechEventCallback): void {
    this.onResult = callback
  }

  /** Set the error callback */
  onErrorCallback(callback: (error: string) => void): void {
    this.onError = callback
  }

  /** Set the status change callback */
  onStatusChangeCallback(callback: (isListening: boolean) => void): void {
    this.onStatusChange = callback
  }

  /** Trigger a result event to registered callbacks */
  protected triggerResult(result: TranscriptionResult): void {
    if (this.onResult) {
      this.onResult(result)
    }
  }

  /** Trigger an error event to registered callbacks */
  protected triggerError(error: string): void {
    if (this.onError) {
      this.onError(error)
    }
  }

  /** Trigger a status change event */
  protected triggerStatusChange(isListening: boolean): void {
    if (this.onStatusChange) {
      this.onStatusChange(isListening)
    }
  }

  /** Abstract method to be implemented by subclasses */
  abstract dispose(): Promise<void>
}

// ============================================================
// BROWSER SPEECH SERVICE (Web Speech API)
// ============================================================

/**
 * Browser-based speech recognition using the Web Speech API.
 * Supports Chrome-based browsers on desktop and mobile.
 */
export class BrowserSpeechService extends SpeechToTextService {
  /** The SpeechRecognition instance */
  private recognition: SpeechRecognition | null = null
  /** Timeout ID for max duration */
  private durationTimeout: NodeJS.Timeout | null = null
  /** Whether the Web Speech API is available */
  private isApiAvailable: boolean

  constructor(options: SpeechServiceOptions = {}) {
    super(options)
    this.isApiAvailable = this.checkApiAvailability()
  }

  /**
   * Check if the Web Speech API is available in the current browser.
   */
  private checkApiAvailability(): boolean {
    if (typeof window === "undefined") {
      return false
    }
    return !!(
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition
    )
  }

  /**
   * Initialize the SpeechRecognition instance with proper configuration.
   */
  private initializeRecognition(): void {
    if (!this.isApiAvailable) {
      throw new Error("Web Speech API is not available in this browser")
    }

    // Use the appropriate SpeechRecognition constructor
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    this.recognition = new SpeechRecognition()

    // Configure recognition settings
    this.recognition.continuous = this.options.continuous || false
    this.recognition.interimResults = this.options.interimResults || true

    // Set language based on language hint
    const language = this.determineLanguage()
    this.recognition.lang = language

    // Handle recognition results
    this.recognition.onresult = (event: SpeechRecognitionEvent) => {
      const last = event.results.length - 1
      const transcript = event.results[last][0].transcript

      // Get final transcript (last result is final if interimResults is true)
      const isFinal = event.results[last].isFinal
      const confidence =
        event.results[last][0].confidence !== undefined
          ? event.results[last][0].confidence
          : undefined

      this.triggerResult({
        text: transcript,
        confidence,
        language,
        isFinal,
      })
    }

    // Handle recognition errors
    this.recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      this.triggerError(
        `Speech recognition error: ${event.error}. ${
          event.transcript ? `Transcript: "${event.transcript}"` : ""
        }`
      )
    }

    // Handle recognition end (auto-restart if continuous)
    this.recognition.onend = () => {
      if (this.isListening && this.options.continuous) {
        this.startListening().catch((err) =>
          this.triggerError(err.message)
        )
      }
      this.triggerStatusChange(false)
    }
  }

  /**
   * Determine the language code based on the language hint.
   */
  private determineLanguage(): string {
    const hint = this.options.languageHint

    switch (hint) {
      case "bn":
        return "bn-BD" // Bengali (Bangladesh)
      case "en":
      default:
        return "en-US" // English (US)
    }
  }

  /**
   * Start listening for speech input using the Web Speech API.
   */
  async startListening(): Promise<void> {
    if (this.isListening) {
      return // Already listening
    }

    if (!this.recognition) {
      this.initializeRecognition()
    }

    return new Promise((resolve, reject) => {
      try {
        this.isListening = true
        this.triggerStatusChange(true)
        this.recognition!.start()
        resolve()
      } catch (error) {
        this.isListening = false
        this.triggerStatusChange(false)
        reject(error)
      }
    })
  }

  /**
   * Stop listening for speech input.
   */
  async stopListening(): Promise<void> {
    if (!this.isListening) {
      return // Not listening
    }

    return new Promise((resolve) => {
      if (this.recognition) {
        this.recognition.stop()
      }
      this.isListening = false
      this.triggerStatusChange(false)
      if (this.durationTimeout) {
        clearTimeout(this.durationTimeout)
        this.durationTimeout = null
      }
      resolve()
    })
  }

  /**
   * Set a maximum duration for listening, after which it will automatically stop.
   */
  setMaxDuration(seconds: number): void {
    if (this.durationTimeout) {
      clearTimeout(this.durationTimeout)
    }
    if (seconds > 0) {
      this.durationTimeout = setTimeout(() => {
        this.stopListening().then(() => {
          this.triggerError(
            "Maximum listening duration exceeded. Stopping transcription."
          )
        })
      }, seconds * 1000)
    }
  }

  /**
   * Dispose of resources used by the speech service.
   */
  async dispose(): Promise<void> {
    await this.stopListening()
    this.recognition = null
  }
}

// ==========================================================//
// BANGLAISH PROCESSOR
// ============================================================

/**
 * Processes and normalizes Banglish (Bengali transliterated using Latin characters)
 * text for better speech recognition and financial parsing.
 */
export class BanglishProcessor {
  /**
   * Convert Banglish text to Bengali script (for display/storage).
   * In a production system, this would use a proper transliteration library.
   */
  static toBangla(text: string): string {
    // Placeholder: In production, use a transliteration library like 'bangla-transliterate'
    // For now, return the original text
    return text
  }

  /**
   * Convert Bengali script to Banglish (Latin transliteration).
   * Useful for speech recognition when users prefer typing in Latin characters.
   */
  static toBanglish(text: string): string {
    // Placeholder: In production, use proper transliteration
    // Map common Bengali words to Banglish
    const banglaToBanglish: Record<string, string> = {
      // Common financial terms
      "টাকা": "tk",
      "দ pagar": "dp",
      "নগদ": "ngod",
      "ব্যাংক": "bank",
      "ট্রান্সാ�্যাকশন": "transaction",
      "জনাল": "journal",
      "আয়": "income",
      "খরচ": "expense",
      "লভ":"profit",
      "ক্ষতি":"loss",
      "ব্যাতার":"interest",
      "মূলয়":"value",
      "নিRating":"rate",
    }

    // Simple substring replacement for common terms
    let result = text
    for (const [bangla, banglish] of Object.entries(banglaToBanglish)) {
      result = result.replace(new RegExp(bangla, "gi"), banglish)
    }
    return result
  }

  /**
   * Detect if the text is primarily Banglish, Bengali, or English.
   */
  static detectLanguageMode(text: string): "banglish" | "bengali" | "english" {
    const banglaScriptRegex = /[\u0980-\u09FF]/ // Bengali Unicode range
    const englishWords = text.match(/\b[a-zA-Z]+\b/g) || []

    const hasBanglaScript = banglaScriptRegex.test(text)
    const englishRatio = englishWords.length / Math.max(text.split(" ").length, 1)

    if (hasBanglaScript && englishRatio < 0.3) {
      return "bengali"
    } else if (!hasBanglaScript && englishRatio < 0.3) {
      return "banglish"
    }
    return "english"
  }

  /**
   * Extract currency amounts from text in various formats.
   * Supports BDT (৳), USD ($), and numeric amounts.
   */
  static extractCurrencyFromText(text: string): {
    amount: number
    currency: "BDT" | "USD" | null
    originalText: string
  } {
    const cleanText = text.replace(/[৳$]/g, "").trim()
    const amountMatch = cleanText.match(/[\d,]+(\.\d+)?/)

    if (!amountMatch) {
      return { amount: 0, currency: null, originalText: text }
    }

    const amountStr = amountMatch[0].replace(/,/g, "")
    const amount = parseFloat(amountStr)

    // Determine currency based on original text
    let currency: "BDT" | "USD" | null = null
    if (text.includes("৳") || text.toLowerCase().includes("tk")) {
      currency = "BDT"
    } else if (text.includes("$") || text.toLowerCase().includes("usd")) {
      currency = "USD"
    }

    return { amount, currency, originalText: text }
  }
}

// ==========================================================//
// FINBOT SPEECH INTEGRATION
// ============================================================

/**
 * Processes speech input through FinBot's pipeline for financial transaction parsing.
 * Integrates speech recognition with the AI agent's transaction understanding capabilities.
 */
export class FinBotSpeechIntegration {
  /** The speech service instance */
  private speechService: BrowserSpeechService | null = null
  /** Language mode detection */
  private languageMode: "banglish" | "bengali" | "english" = "english"
  /** Callback for processed transactions */
  private onTransactionCallback: ((transaction: any) => void) | null = null
  /** Callback for raw transcription */
  private onTranscriptionCallback: ((text: string, language: string) => void) | null = null

  /**
   * Initialize the FinBot speech integration with a speech service.
   */
  initialize(speechService: BrowserSpeechService): void {
    this.speechService = speechService

    // Set up result handler
    speechService.onResultCallback((result) => {
      this.handleTranscriptionResult(result)
    })

    // Set up error handler
    speechService.onErrorCallback((error) => {
      this.handleSpeechError(error)
    })

    // Set up status change handler
    speechService.onStatusChangeCallback((isListening) => {
      this.handleStatusChange(isListening)
    })
  }

  /**
   * Handle a transcription result from the speech service.
   */
  private handleTranscriptionResult(result: TranscriptionResult): void {
    const { text, language, isFinal } = result

    // Update language mode based on detected language
    if (isFinal && language) {
      this.languageMode = BanglishProcessor.detectLanguageMode(text)
    }

    // Call raw transcription callback
    if (this.onTranscriptionCallback) {
      this.onTranscriptionCallback(text, language || "en-US")
    }

    // If final result, process through FinBot pipeline
    if (isFinal) {
      this.processThroughFinBot(text, language || "en-US")
    }
  }

  /**
   * Process transcription through FinBot's text parsing pipeline.
   */
  private processThroughFinBot(text: string, language: string): void {
    // Parse the text for financial entities and intent
    const parsed = this.parseFinancialText(text, language)

    // Call transaction callback if set
    if (this.onTransactionCallback && parsed.intent) {
      this.onTransactionCallback(parsed)
    }
  }

  /**
   * Parse financial text from speech input.
   */
  private parseFinancialText(
    text: string,
    language: string
  ): {
    intent: string
    entities: Record<string, any>
    confidence: number
    originalText: string
  } {
    // Default result
    const result = {
      intent: "unknown",
      entities: {},
      confidence: 0.5,
      originalText: text,
    }

    const lowerText = text.toLowerCase().trim()

    // Check for common financial phrases
    if (
      lowerText.includes("transfer") ||
      lowerText.includes("send money") ||
      lowerText.includes("pay")
    ) {
      result.intent = "create_transaction"
    } else if (
      lowerText.includes("balance") ||
      lowerText.includes("how much") ||
      lowerText.includes("total")
    ) {
      result.intent = "balance_query"
    } else if (
      lowerText.includes("profit") ||
      lowerText.includes("profit loss") ||
      lowerText.includes("income")
    ) {
      result.intent = "profit_loss_query"
    } else if (lowerText.includes("reverse") || lowerText.includes("undo")) {
      result.intent = "reverse_transaction"
    } else if (
      lowerText.includes("category") ||
      lowerText.includes("categories")
    ) {
      result.intent = "category_query"
    }

    // Extract currency and amount
    const currencyInfo = BanglishProcessor.extractCurrencyFromText(text)
    result.entities.amount = currencyInfo.amount
    result.entities.currency = currencyInfo.currency

    // Extract category if mentioned
    const categoryKeywords: Record<string, string> = {
      "grocery": "groceries",
      "food": "groceries",
      "rent": "rent",
      "shopping": "miscellaneous",
      "bill": "utilities",
      "electricity": "electricity",
      "medical": "medical",
      "medicine": "medicine",
    }

    for (const [keyword, category] of Object.entries(categoryKeywords)) {
      if (lowerText.includes(keyword)) {
        result.entities.category = category
        break
      }
    }

    // Set confidence based on how much we could parse
    result.confidence = this.calculateConfidence(lowerText, result.intent)

    return result
  }

  /**
   * Calculate confidence score based on how much of the text could be parsed.
   */
  private calculateConfidence(
    text: string,
    intent: string
  ): number {
    if (intent === "unknown") return 0.2

    const keyWords: Record<string, number> = {
      "create_transaction": 0.8,
      "balance_query": 0.9,
      "profit_loss_query": 0.85,
      "reverse_transaction": 0.7,
      "category_query": 0.75,
    }

    return (intent ? (intent in keyWords ? keyWords[intent] : 0.5) : 0.3)
  }

  /**
   * Handle speech recognition errors.
   */
  private handleSpeechError(error: string): void {
    console.error("Speech recognition error:", error)
    // Could surface error to user via UI
  }

  /**
   * Handle status changes (listening start/stop).
   */
  private handleStatusChange(isListening: boolean): void {
    // Could update UI state
  }

  /**
   * Set callback for processed transactions from speech input.
   */
  onTransaction(callback: (transaction: any) => void): void {
    this.onTransactionCallback = callback
  }

  /**
   * Set callback for raw transcription text.
   */
  onTranscription(callback: (text: string, language: string) => void): void {
    this.onTranscriptionCallback = callback
  }

  /**
   * Start listening for speech input and process through FinBot.
   */
  async startListening(): Promise<void> {
    if (!this.speechService) {
      throw new Error("Speech service not initialized")
    }
    await this.speechService.startListening()
  }

  /**
   * Stop listening for speech input.
   */
  async stopListening(): Promise<void> {
    if (!this.speechService) {
      return
    }
    await this.speechService.stopListening()
  }

  /**
   * Check if the speech service is currently listening.
   */
  isListening(): boolean {
    return this.speechService?.isActive() || false
  }

  /**
   * Dispose of all resources.
   */
  async dispose(): Promise<void> {
    if (this.speechService) {
      await this.speechService.dispose()
    }
  }
}

// ==========================================================//
// EXPORT TYPE DEFINITIONS AND CONVENIENCE FUNCTIONS
// ============================================================

/**
 * Create a configured BrowserSpeechService for FinPilot AI.
 * Sets up default options optimized for financial Bengali/English/Banglish use.
 */
export function createFinPilotSpeechService(
  options: SpeechServiceOptions = {}
): BrowserSpeechService {
  const defaultOptions: SpeechServiceOptions = {
    languageHint: "en", // Default to English, auto-detect Banglish/Bengali
    continuous: false,
    interimResults: true,
  }

  return new BrowserSpeechService({ ...defaultOptions, ...options })
}

/**
 * Process a speech transcript through FinBot's financial parsing pipeline.
 * Returns parsed intent, entities, and confidence score.
 */
export function parseSpeechForFinance(
  text: string,
  language: string = "en-US"
): {
  intent: string
  entities: Record<string, any>
  confidence: number
  originalText: string
} {
  const lowerText = text.toLowerCase().trim()

  // Determine intent
  let intent = "unknown"
  if (
    lowerText.includes("transfer") ||
    lowerText.includes("send money") ||
    lowerText.includes("pay")
  ) {
    intent = "create_transaction"
  } else if (
    lowerText.includes("balance") ||
    lowerText.includes("how much") ||
    lowerText.includes("total")
  ) {
    intent = "balance_query"
  } else if (
    lowerText.includes("profit") ||
    lowerText.includes("profit loss") ||
    lowerText.includes("income")
  ) {
    intent = "profit_loss_query"
  } else if (lowerText.includes("reverse") || lowerText.includes("undo")) {
    intent = "reverse_transaction"
  }

  // Extract currency
  const currencyInfo = BanglishProcessor.extractCurrencyFromText(text)

  // Calculate confidence
  const confidenceMap: Record<string, number> = {
    create_transaction: 0.8,
    balance_query: 0.9,
    profit_loss_query: 0.85,
    reverse_transaction: 0.7,
    unknown: 0.3,
  }
  const confidence = confidenceMap[intent] || 0.5

  return {
    intent,
    entities: {
      amount: currencyInfo.amount,
      currency: currencyInfo.currency,
      ...(currencyInfo.currency && { currency }),
    },
    confidence,
    originalText: text,
  }
}