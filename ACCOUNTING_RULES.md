# FinPilot AI Accounting Rules

## Core Principles

### 1. Double-Entry Bookkeeping
Every financial transaction must have balanced debits and credits:
- **Total Debits = Total Credits** for every journal entry
- No transaction is posted unless balanced
- Every line affects at least one account

### 2. Personal and Business Separation
- Personal and business workspaces have **strictly separate charts of accounts**
- Owner contributions and withdrawals are explicitly classified
- Personal expenses paying business bills create owner-funding entries
- Business funds used for personal expenses are classified as owner drawings
- **Never** mix personal and business transactions without proper classification

### 3. Currency Precision
- All amounts stored as **integer minor currency units**
- BDT: poisha (1/100 of Taka)
- USD: cents (1/100 of Dollar)
- **Never** use floating-point for amounts in database or calculations
- Exchange rates stored with 6 decimal places of precision

### 4. Audit Trail and Immutability
- **Posted transactions are immutable** - never delete or modify
- Reversals create **new reversing entries** that negate original amounts
- Original entries preserved with status "reversed" for historical accuracy
- Every action logged in `audit_log` table with user, time, and context
- SHA-256 hash of journal entries for integrity verification

### 5. Transaction States
```
Draft → Pending Review → Approved → Posted
     ↘
      Reversed
```

- **Draft**: Initial entry, not yet reviewed
- **Pending Review**: Awaiting user/owner approval
- **Approved**: Reviewed and approved, ready for posting
- **Posted**: finalized in the ledger, balances updated
- **Reversed**: Cancelled via reversing entry, original preserved

### 6. Account Classification Rules

#### Asset Accounts (Normal Balance: Debit)
- `asset`: General asset account
- `cash`: Cash on hand or in hand
- `bank`: Bank account balances
- `receivables`: Amounts owed to the business/personal
- `inventory`: Goods held for sale/resale

#### Liability Accounts (Normal Balance: Credit)
- `liability`: General liability
- `payables`: Amounts owed to vendors/suppliers
- `loan`: Outstanding loans (personal or business)
- `courier_payable`: Payments due to courier services

#### Equity Accounts (Normal Balance: Credit)
- `owners_equity`: Owner's stake in the business
- `capital_contribution`: Initial or additional capital invested
- `drawings`: Owner withdrawals from business

#### Revenue Accounts (Normal Balance: Credit)
- `sales`: Primary business revenue
- `income`: Other income sources

#### Expense Accounts (Normal Balance: Debit)
- `expense`: General operating expense
- `cogs`: Cost of goods sold
- `operating_expense`: Rent, utilities, salaries
- `marketing_expense`: Advertising, promotion
- `courier_fee`: Delivery and shipping costs
- `refund`: Customer refunds given
- `personal_expense`: Personal category expenses
- `family_expense`: Family-related expenses
- `business_expense`: Business operating expenses

### 7. Category Classification Rules

#### Personal Finance Categories (from project spec)
All personal expense categories follow the normal balance of `expense` (debit):
- Grocery, household, rent, maintenance, utilities (electricity, gas, water)
- Communication (internet, mobile)
- Medical (treatment, medicine, hospital)
- Allowance (parents), family support, spouse/children
- Education, transportation, fuel
- Clothing, personal care
- Travel, gifts, charity (zakat)
- Debt repayment, installments (EMI), emergency fund, savings
- Investments, miscellaneous

#### Business Finance Categories (from project spec)
All business expense categories follow the normal balance of `expense` (debit):
- Office rent, salaries, internet/electricity
- Software subscriptions, packaging, transport
- Administrative expenses, payment gateway fees
- Professional services, taxes
- Custom categories

#### Revenue/Income Categories
- `sales`: Primary business sales revenue
- `delivery_charges`: Customer-paid delivery/ shipping fees

### 8. Owner Contribution and Withdrawal Rules

#### Capital Contribution (Personal → Business)
- **Debit**: Cash/Bank account
- **Credit**: Owner Equity (owners_equity account)
- Records personal funds invested into business

#### Owner Withdrawals (Business → Personal)
- **Debit**: Owner Drawings account
- **Credit**: Cash/Bank account
- Records personal funds taken from business
- **NOT** classified as business expenses

#### Personal Paying Business Expense
- **Debit**: Business Expense account
- **Credit**: Cash/Bank account
- Creates an implicit "owner payable" or funding entry
- Clearly flagged in UI with warning: "Personal funds paying business expense"

#### Business Paying Personal Expense
- **Debit**: Owner Drawings account
- **Credit**: Cash/Bank account
- Clearly flagged: "Business funds for personal use - owner drawings"
- **NOT** classified as operating expense

### 9. Currency Conversion Rules

#### BDT ↔ USD Conversion
- All conversions use **integer arithmetic** to avoid floating-point errors
- Rate stored as: `1 USD = X BDT` (or inverse)
- Conversion formula:
  ```
  BDT amount in poisha → (amount / 100) → taka → (taka / rate) → USD → (USD * 100) → cents
  USD amount in cents → (amount / 100) → USD → (USD * rate) → taka → (taka * 100) → poisha
  ```
- Default rate: 1 USD = 118 BDT (user-configurable)
- Rates stored with date tracking for historical accuracy

### 10. Reversal Rules

#### How to Reverse a Posted Transaction
1. Create a **reversing journal entry** with inverted debits/credits
2. Each line's debit becomes credit and vice versa
3. Amounts remain the same (only sides swap)
4. Original entry marked as "reversed" but never deleted
5. Reversing entry marked with reason and linked to original

#### When Reversals Are Allowed
- Only **posted** transactions can be reversed
- Draft and pending-review transactions can be deleted/edited normally
- Reversed transactions can be reversed again (creating a chain)
- **Never** reverse a reversal without creating a new entry explaining the chain

#### Reversal Audit Requirements
- Every reversal must have a ** documented reason**
- Reversal user and timestamp recorded
- Original and reversing entries linked via `transaction_id` or descriptive text
- Total debits and credits must still balance after reversal

### 11. Budget and Goal Tracking (Future)

#### Budget Enforcement
- Budgets are **advisory**, not blocking
- Users can override budget warnings
- Budget vs. actual comparison shown in dashboards
- Categories can have monthly/annual budget limits

#### Savings Goals
- Optional feature, opt-in per category
- Track progress toward target amount
- Visual progress indicators in UI
- No blocking behavior - goals are tracking only

### 12. Safety Rules (Never Violate These)

1. **NEVER fabricate accounting records** - AI must always use real user-provided data
2. **NEVER expose passwords, PINs, OTPs, or API secrets** in UI or logs
3. **NEVER allow personal/business mixing without explicit classification**
4. **ALWAYS validate balance** before posting any journal entry
5. **ALWAYS maintain audit trail** - every action must be logged
6. **ALWAYS use integer minor units** for currency - no floating-point math
7. **ALWAYS keep original entries** when reversing - never delete
8. **ALWAYS classify owner contributions/withdrawals** explicitly
9. **ALWAYS document reversal reasons** - required field
10. **ALWAYS respect workspace separation** - personal workspaces cannot access business data and vice versa

### 13. Validation Checklist (Before Posting)

- [ ] Total debits equal total credits (within 1 poisha/cent tolerance)
- [ ] All amounts are integer minor currency units
- [ ] Accounts exist and are active
- [ ] Category is properly classified (personal vs business)
- [ ] No forbidden data (PINs, passwords, OTPs) in description
- [ ] Transaction has valid date and description
- [ ] Source is documented (manual/ai/import/api)
- [ ] User has approval rights for the transaction type
- [ ] Currency is supported (BDT/USD)
- [ ] If cross-currency: exchange rate is recorded

### 14. Edge Cases and Special Handling

#### Zero-Amount Transactions
- Allowed for: Opening balances, initial capital contributions
- Still must balance (debit = credit = 0)
- Flagged for review if unusual

#### Rounding Differences
- Maximum 1 poisha/cent tolerance for balancing
- Differences > 1 unit require manual resolution
- Rounding handled at journal entry creation

#### Multiple Currencies in One Transaction
- Allowed with explicit exchange rate recording
- Each line must specify its currency
- Final balancing done in home currency
- Exchange rate stored in `exchange_rates` table

#### Imported Transactions (CSV, Bank Feeds)
- Must pass validation before import
- Source flagged as "import" for audit
- User reviews and confirms each imported transaction
- Exchange rates applied at import time if needed

#### AI-Generated Transactions
- AI must respect all accounting rules
- AI suggestions marked with "ai" source for review
- User must approve before moving to pending_review
- AI never bypasses the balance validation

### 15. Compliance and Reporting

#### Monthly Close Process
1. Review all transactions for the month
2. Verify all journal entries are balanced
3. Reconcile bank/cash accounts
4. Generate P&L and balance sheet
5. Archive approved transactions
6. Reset draft/pending for new month

#### Financial Statement Generation
- **Balance Sheet**: Assets = Liabilities + Equity (at a point in time)
- **Profit & Loss**: Revenue - COGS - Expenses = Net Profit (over a period)
- **Cash Flow**: Operating + Investing + Financing activities
- All statements respect personal/business separation

#### Tax Preparation Support
- Categories mapped to tax lines where applicable
- Exportable reports in BDT/USD
- Exchange rate history for foreign currency transactions
- Audit-ready documentation with timestamps and user attribution