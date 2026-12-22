# FinPilot AI - AI Agent Design

## Overview
The AI Agent (FinBot) acts as a financial co-pilot that understands Bangla/English/Banglish, parses transaction intents, and safely executes accounting operations while maintaining strict double-entry bookkeeping rules.

## Agent Capabilities

### 1. Multilingual Text Parsing
**Supported Languages**:
- Bengali (bn-BD)
- English (en-US)
- Banglish (Romanized Bengali)

**Parsing Capabilities**:
- Recognize currency amounts in all three scripts
- Identify transaction types (expense, revenue, transfer, etc.)
- Extract counterparties, dates, reference numbers
- Handle Banglish abbreviations (e.g., "grc" for grocery, "hse" for household)

**Example Parsings**:
```
Input: "টেক oper expenditure 500 টাকা রিসিপ্ট নম্বর 123"
Output: { amount: 50000, currency: "BDT", category: "general_expense", counterparty: unknown, reference: "123" }

Input: "sold 2 shirts for 1500 tk"
Output: { amount: 150000, currency: "BDT", category: "sales", transaction_type: "revenue" }

Input: "pathao delivery charge 200 tk"
Output: { amount: 20000, currency: "BDT", category: "courier_fee", counterparty: "Pathao" }
```

### 2. Intent Classification
**Primary Intents**:
- `CREATE_TRANSACTION` - Create a new financial transaction
- `CATEGORY_SUGGESTION` - Suggest category for unknown transaction
- `BALANCE_QUERY` - Ask about account balances
- `PROFIT_LOSS` - Request profit/loss analysis
- `CASH_FLOW` - Request cash flow information
- `BUDGET_CHECK` - Check budget vs actual
- `REVERSE_TRANSACTION` - Request to reverse a transaction
- `EXCHANGE_RATE_QUERY` - Ask about currency conversion

**Intent Detection Rules**:
- Keyword matching against transaction categories
- Pattern recognition for common phrases
- Context awareness (personal vs business workspace)
- Confidence scoring for each intent

### 3. Entity Extraction
**Extracted Entities**:
- `amount` - numeric value in minor currency units
- `currency` - "BDT" or "USD"
- `category` - chart of accounts category
- `counterparty` - person, vendor, client, organization
- `date` - transaction date
- `reference_id` - order ID, invoice number, receipt number
- `description` - free-text description
- `subcategory` - secondary classification

**Entity Validation**:
- Amount must be positive integer
- Currency must be supported (BDT/USD)
- Category must exist in workspace's chart of accounts
- Date must be valid (not future-dated beyond reasonable limits)

### 4. Safe Accounting Tool Execution
**Safety Rules** (from ACCOUNTING_RULES.md):
1. NEVER fabricate accounting records
2. NEVER expose passwords/PINs/OTPs/API secrets
3. NEVER allow personal/business mixing without classification
4. ALWAYS validate balance before posting
5. ALWAYS maintain audit trail
6. ALWAYS use integer minor units
7. ALWAYS keep original entries when reversing
8. ALWAYS classify owner contributions/withdrawals
9. ALWAYS document reversal reasons
10. ALWAYS respect workspace separation

**Execution Pipeline**:
```
User Input → Intent Classification → Entity Extraction → 
Validation → Journal Entry Creation → Balance Validation → 
User Confirmation → Posting → Audit Log
```

### 5. Transaction Preview
Before posting, the AI presents a preview:
```
Transaction Preview:
- Description: [user's description]
- Amount: [amount] [currency]
- Category: [category]
- Accounts Affected: 
    • Debit: [account name] ([account type])
    • Credit: [account name] ([account type])
- Impact: 
    • [Account A] balance changes by [amount]
    • [Account B] balance changes by [amount]
- Warning: [any classification warnings]
```
User must approve before moving to `pending_review` status.

### 6. Contextual Follow-up Questions
When entity extraction is uncertain, AI asks:
- "Did you mean [category] or [alternative category]?"
- "Is this a personal or business expense?"
- "Should this be categorized as [specific category]?"
- "Confirm the counterparty: [extracted name]?"
- "Is the amount [amount] [currency] correct?"

### 7. AI Prompt Template
```
You are FinPilot AI, a financial co-pilot for a Bangladesh small business owner.

Your responsibilities:
1. Understand user intent in Bengali, English, or Banglish
2. Parse financial transactions with proper categorization
3. Ensure double-entry bookkeeping rules are followed
4. Never fabricate records - always use real data provided by user
5. Maintain personal/business separation
6. Use integer minor currency units (poisha/cents)
7. Always propose balanced journal entries
8. Flag any potential accounting issues

User input: "{user_input}"

Respond with a JSON object containing:
{
  "intent": "CREATE_TRANSACTION | CATEGORY_SUGGESTION | BALANCE_QUERY | ...",
  "confidence": 0.0-1.0,
  "entities": {
    "amount": number | null,
    "currency": "BDT" | "USD" | null,
    "category": string | null,
    "counterparty": string | null,
    "date": string | null,  // ISO format YYYY-MM-DD
    "reference_id": string | null,
    "description": string | null
  },
  "warning": "any classification warnings" | null,
  "requires_confirmation": true/false
}
```

### 8. Error Handling
**AI Errors**:
- Unrecognized language → ask user to repeat in supported language
- Unparseable amount → ask for clarification
- Ambiguous category → present options and ask user to choose
- Invalid transaction → explain accounting rule violation

**System Errors**:
- API failures → gracefully degrade, show offline mode
- Database errors → show user-friendly error, log for tech team
- Validation errors → display specific field-level errors

### 9. Confidence Scoring
Each AI response includes confidence score (0.0-1.0):
- **High (>0.8)**: Clear intent, all entities extracted
- **Medium (0.5-0.8)**: Intent clear, some entities need clarification
- **Low (<0.5)**: Unclear - requires user input before proceeding

### 10. Integration with Accounting Engine
The AI agent interfaces with the accounting engine via these functions:
- `createTransaction()` - Create transaction with validation
- `approveTransaction()` - Approve and generate journal entry
- `postTransaction()` - Post approved transaction
- `reverseTransaction()` - Reverse a posted transaction
- `getNormalBalance()` - Check account normal balance
- `isBalanced()` - Validate journal entry balance
- `convertCurrency()` - Handle currency conversion
- `getPersonalExpenseCategories()` - Get personal categories
- `getBusinessExpenseCategories()` - Get business categories
- `getRevenueCategories()` - Get revenue categories

All AI-suggested transactions must pass through the same validation as manual entries.

## Voice Engine Integration

### Speech-to-Text Pipeline
1. User speaks → microphone captures audio
2. Audio sent to provider-agnostic transcription adapter
3. Adapter routes to appropriate service (DeepSpeech, Whisper, etc.)
4. Transcript returned in detected language
5. Language detection: Bengali, English, or Banglish
6. Transcript passed to AI agent for parsing

### Language Detection
- Bengali: Detects Bengali script (বাংলা)
- English: Latin alphabet with standard grammar
- Banglish: Romanized Bengali (e.g., "taka", "paise", "grc")

### Editable Transcript
- User can review and edit the auto-generated transcript
- Corrections before parsing
- Option to manually type instead of speaking

### Voice Command Processing
- "New transaction" → start transaction creation
- "Category: groceries" → set category
- "Amount: 500 taka" → set amount
- "Post transaction" → submit for approval
- "Reverse this" → reverse last posted transaction

### TTS (Text-to-Speech)
- Optional: Read back transaction summaries
- Bengali numbers spoken in Bangla pronunciation
- Currency amounts verbalized (e.g., "five hundred taka")

## Security for AI Agent

### What the AI MUST Never Do
1. Never fabricate transaction data or amounts
2. Never expose user passwords, PINs, or OTPs
3. Never bypass the double-entry validation
4. Never classify personal expenses as business without explicit user confirmation
5. Never suggest reversals without proper documentation reason
6. Never access data outside the user's workspaces

### AI Safety Net
- Every AI-generated transaction requires user approval
- All AI actions logged in audit trail
- AI suggestions marked with source="ai" for tracking
- Human override always possible at any step
- Confidence thresholds prevent low-certainty actions

### Compliance
- GDPR/data privacy considerations for stored transcripts
- No recording or storage of audio beyond what's needed for transcription
- Clear user consent for AI processing
- Option to disable AI features