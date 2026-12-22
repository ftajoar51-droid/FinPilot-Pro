# FinPilot AI - Database Schema

## Overview
PostgreSQL database schema for FinPilot AI with Row Level Security (RLS), designed for double-entry accounting with personal/business workspace separation.

## Connection Setup
- **Provider**: Supabase PostgreSQL
- **Connection String**: `postgresql://postgres:[password]@db.[project].supabase.co:5432`
- **Pooling**: `pgxpool` with max 20 connections
- **SSL**: Required (Supabase enforced)

## Schema Design Principles

### 1. Row Level Security (RLS)
- Every table has RLS enabled
- Policy: `workspace_id` isolation - users can only access their workspace data
- Admin bypass policy for superusers
- All queries must include `workspace_id` filter or RLS will block access

### 2. Workspace Separation
- Two workspace types: `personal` and `business`
- Prefixed workspace IDs: `personal-{id}`, `business-{id}`
- Strict separation - no cross-workspace queries without explicit permission
- Owner can have access to both workspaces if needed

### 3. Integer Currency Precision
- All monetary amounts stored as `bigint` in minor units
- BDT: poisha (1/100 Taka)
- USD: cents (1/100 Dollar)
- Exchange rates stored as `double precision` with 6 decimal places
- Never use `decimal` or `float` for transaction amounts

### 4. Audit Trail
- `created_at`, `updated_at` on every table
- `created_by` references `auth.users.id`
- `updated_by` references `auth.users.id`
- `version` column for optimistic locking
- `action_type` in audit log: INSERT, UPDATE, DELETE, REVERSE

### 5. Soft Deletes
- All tables have `is_deleted` boolean flag
- `deleted_at` timestamp for audit
- Never hard-delete financial records
- RLS filters out deleted records by default

## Tables

### 1. `profiles` (extends Supabase auth.users)
```sql
CREATE TABLE profiles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  role 'enum'['user', 'admin', 'superadmin'] DEFAULT 'user',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  is_active BOOLEAN DEFAULT true,
  -- Workspace assignment
  default_workspace 'enum'['personal', 'business'] DEFAULT 'personal',
  -- Profile preferences
  preferred_currency 'enum'['BDT', 'USD'] DEFAULT 'BDT',
  locale 'enum'['bn', 'en', 'banglish'] DEFAULT 'en',
  time_zone TEXT DEFAULT 'Asia/Dhaka'
)
```

### 2. `workspaces`
```sql
CREATE TABLE workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  type 'enum'['personal', 'business'] NOT NULL,
  description TEXT,
  currency 'enum'['BDT', 'USD'] DEFAULT 'BDT',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  is_active BOOLEAN DEFAULT true,
  -- Owner
  owner_id UUID REFERENCES profiles(id),
  -- Settings
  tax_rate_bdt_per_usd DOUBLE PRECISION DEFAULT 118.00,
  exchange_rate_source 'enum'['manual', 'api', 'auto'] DEFAULT 'manual',
  exchange_rate_last_updated TIMESTAMPTZ
)
```

### 3. `accounts` (Chart of Accounts)
```sql
CREATE TABLE accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type 'enum'[
    'asset', 'cash', 'bank', 'receivables', 'inventory',
    'liability', 'payables', 'loan', 'courier_payable',
    'equity', 'owners_equity', 'capital_contribution', 'drawings',
    'revenue', 'sales', 'income',
    'expense', 'cogs', 'operating_expense', 'marketing_expense', 
    'courier_fee', 'refund',
    'personal_expense', 'family_expense', 'business_expense'
  ] NOT NULL,
  subtype TEXT,
  currency 'enum'['BDT', 'USD'] NOT NULL DEFAULT 'BDT',
  balance bigint DEFAULT 0, -- in minor currency units (poisha/cents)
  is_active BOOLEAN DEFAULT true,
  sort_order INTEGER DEFAULT 0,
  bengali_name TEXT,
  banglish_name TEXT,
  description TEXT,
  -- Audit
  created_at TIMESTAMPTZ DEFAULT now(),
  created_by UUID REFERENCES profiles(id),
  updated_at TIMESTAMPTZ DEFAULT now(),
  updated_by UUID REFERENCES profiles(id),
  version INTEGER DEFAULT 1,
  is_deleted BOOLEAN DEFAULT false,
  deleted_at TIMESTAMPTZ
)
```

### 4. `categories`
```sql
CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type 'enum'[
    'asset', 'cash', 'bank', 'receivables', 'inventory',
    'liability', 'payables', 'loan', 'courier_payable',
    'equity', 'owners_equity', 'capital_contribution', 'drawings',
    'revenue', 'sales', 'income',
    'expense', 'cogs', 'operating_expense', 'marketing_expense', 
    'courier_fee', 'refund',
    'personal_expense', 'family_expense', 'business_expense'
  ] NOT NULL,
  parent_id UUID REFERENCES categories(id), -- self-referential for subcategories
  is_default BOOLEAN DEFAULT false,
  sort_order INTEGER DEFAULT 0,
  bengali_name TEXT,
  banglish_name TEXT,
  description TEXT,
  -- Audit
  created_at TIMESTAMPTZ DEFAULT now(),
  created_by UUID REFERENCES profiles(id),
  updated_at TIMESTAMPTZ DEFAULT now(),
  updated_by UUID REFERENCES profiles(id),
  version INTEGER DEFAULT 1,
  is_deleted BOOLEAN DEFAULT false,
  deleted_at TIMESTAMPTZ,
  -- Constraint: within a workspace, name must be unique (per level)
  CONSTRAINT unique_workspace_category UNIQUE (workspace_id, name, COALESCE(parent_id, ''))
)
```

### 5. `transactions`
```sql
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id),
  date DATE NOT NULL,
  posting_date DATE, -- when posted to ledger (may differ from date)
  description TEXT NOT NULL,
  category_id UUID REFERENCES categories(id),
  subcategory_id UUID REFERENCES categories(id),
  currency 'enum'['BDT', 'USD'] NOT NULL DEFAULT 'BDT',
  amount bigint NOT NULL, -- in minor currency units
  counterparty TEXT, -- vendor, client, person, etc.
  reference_id TEXT, -- order ID, invoice number, receipt number
  source 'enum'['manual', 'ai', 'import', 'api'] NOT NULL DEFAULT 'manual',
  status 'enum'['draft', 'pending_review', 'approved', 'posted', 'reversed'] DEFAULT 'draft',
  journal_entry_id UUID REFERENCES journal_entries(id), -- nullable until posted
  -- Budget tracking
  budget_limit bigint, -- NULL = no budget, 0 = unlimited
  budget_used bigint DEFAULT 0,
  -- Audit
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  is_deleted BOOLEAN DEFAULT false,
  deleted_at TIMESTAMPTZ
)
```

### 6. `journal_entries`
```sql
CREATE TABLE journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES transactions(id), -- FK if linked to transaction
  date DATE NOT NULL,
  description TEXT NOT NULL,
  source 'enum'['manual', 'ai', 'import', 'api'] NOT NULL DEFAULT 'manual',
  status 'enum'['draft', 'pending_review', 'approved', 'posted', 'reversed'] DEFAULT 'draft',
  -- Audit
  created_at TIMESTAMPTZ DEFAULT now(),
  created_by UUID REFERENCES profiles(id),
  updated_at TIMESTAMPTZ DEFAULT now(),
  updated_by UUID REFERENCES profiles(id),
  version INTEGER DEFAULT 1,
  is_deleted BOOLEAN DEFAULT false,
  deleted_at TIMESTAMPTZ,
  -- Constraint: must balance (enplemented via trigger or app logic)
  CONSTRAINT balanced_entry CHECK (
    -- Total debits = total credits
    -- Implemented via trigger below
  )
)
```

### 7. `journal_lines` (the actual double-entry lines)
```sql
CREATE TABLE journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id UUID NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES accounts(id),
  debit bigint DEFAULT 0, -- in minor currency units, 0 if not a debit
  credit bigint DEFAULT 0, -- in minor currency units, 0 if not a credit
  description TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  -- Constraint: exactly one of debit or credit must be 0 (or both 0 for opening balance)
  CONSTRAINT line_must_be_one_sided CHECK (
    (debit > 0 AND credit = 0) OR (debit = 0 AND credit > 0) OR (debit = 0 AND credit = 0)
  )
)
```

### 8. `exchange_rates`
```sql
CREATE TABLE exchange_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL,
  from_currency 'enum'['BDT', 'USD'] NOT NULL,
  to_currency 'enum'['BDT', 'USD'] NOT NULL,
  rate DOUBLE PRECISION NOT NULL, -- 1 unit of from = rate units of to
  date DATE NOT NULL,
  source 'enum'['manual', 'api', 'auto'] NOT NULL DEFAULT 'manual',
  -- Constraint: unique per (workspace, from, to, date)
  CONSTRAINT unique_exchange_rate UNIQUE (workspace_id, from_currency, to_currency, date)
)
```

### 9. `audit_log`
```sql
CREATE TABLE audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID REFERENCES workspaces(id),
  user_id UUID REFERENCES profiles(id),
  action 'enum'['INSERT', 'UPDATE', 'DELETE', 'REVERSE', 'POST', 'APPROVE'] NOT NULL,
  target_table TEXT NOT NULL, -- e.g., 'transactions', 'journal_entries', 'accounts'
  target_id UUID, -- affected record ID
  old_values JSONB, -- before state (for UPDATE, DELETE)
  new_values JSONB, -- after state (for INSERT, UPDATE)
  timestamp TIMESTAMPTZ DEFAULT now(),
  ip_address INET,
  user_agent TEXT
)
```

### 10. `settings`
```sql
CREATE TABLE settings (
  workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value JSONB NOT NULL,
  -- Constraint: unique key per workspace
  CONSTRAINT unique_workspace_setting UNIQUE (workspace_id, key)
)
```

## Row Level Security Policies

### Example Policy - workspaces table
```sql
CREATE POLICY "Users can view own workspaces" ON workspaces
  FOR SELECT USING (true); -- Simplified; real implementation checks auth

-- Per-workspace isolation:
CREATE POLICy "Users can access own workspace data" ON accounts
  FOR ALL USING (workspace_id = current_setting('app.current_workspace_id'));
```

### Example Policy - transactions table
```sql
CREATE POLICY "Users can CRUD own transactions" ON transactions
  FOR ALL USING (workspace_id = current_setting('app.current_workspace_id'));
```

### Example Policy - journal_entries table  
```sql
CREATE POLICY "Users can view own journal entries" ON journal_entries
  FOR SELECT USING (workspace_id = current_setting('app.current_workspace_id'));
```

### Example Policy - journal_lines table
```sql
CREATE POLICY "Users can view own journal lines" ON journal_lines
  FOR SELECT USING (workspace_id = current_setting('app.current_workspace_id'));
```

### Example Policy - audit_log (admin only, or per-workspace)
```sql
CREATE POLICY "Admins can view audit log" ON audit_log
  FOR ALL USING (
    auth.role() = 'authenticated' AND 
    EXISTS (
      SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'superadmin'
    )
  );
```

## Triggers and Automation

### 1. Update timestamps trigger
```sql
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to all relevant tables
CREATE TRIGGER update_accounts_timestamp
  BEFORE UPDATE ON accounts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_profiles_timestamp
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
-- ... etc
```

### 2. Balance validation trigger on journal_entries
```sql
CREATE OR REPLACE FUNCTION validate_journal_balance()
RETURNS TRIGGER AS $$
DECLARE
  total_debits bigint;
  total_credits bigint;
BEGIN
  SELECT COALESCE(SUM(debit), 0) INTO total_debits FROM journal_lines WHERE journal_entry_id = NEW.id;
  SELECT COALESCE(SUM(credit), 0) INTO total_credits FROM journal_lines WHERE journal_entry_id = NEW.id;
  
  IF total_debits != total_credits THEN
    SIGNAL SQLSTATE '45000' 
      SET MESSAGE_TEXT = 'Journal entry must have balanced debits and credits';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER check_journal_balance
  BEFORE INSERT OR UPDATE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION validate_journal_balance();
```

### 3. Account balance update trigger on journal_lines
```sql
CREATE OR REPLACE FUNCTION update_account_balances()
RETURNS TRIGGER AS $$
DECLARE
  delta bigint; -- positive = debit increases asset/expense, negative = credit increases asset/expense
BEGIN
  -- This is complex - in practice, we update balances via stored procedures
  -- when posting transactions, not via row-level triggers on every insert
  -- The app logic in accounting.ts handles balance updates
  NULL; -- placeholder - no-op at trigger level
END;
$$ LANGUAGE plpgsql;

-- Instead of complex triggers, we update balances in the API layer
-- when transactions move from approved → posted
```

## Indexes for Performance

```sql
-- Primary indexes
CREATE INDEX idx_transactions_workspace_id ON transactions(workspace_id);
CREATE INDEX idx_transactions_status ON transactions(status);
CREATE INDEX idx_transactions_date ON transactions(date);
CREATE INDEX idx_transactions_category_id ON transactions(category_id);

-- Journal entries
CREATE INDEX idx_journal_entries_workspace_id ON journal_entries(workspace_id);
CREATE INDEX idx_journal_entries_transaction_id ON journal_entries(transaction_id);

-- Journal lines
CREATE INDEX idx_journal_lines_entry_id ON journal_lines(journal_entry_id);
CREATE INDEX idx_journal_lines_account_id ON journal_lines(account_id);

-- Accounts
CREATE INDEX idx_accounts_workspace_id ON accounts(workspace_id);
CREATE INDEX idx_accounts_type ON accounts(type);
CREATE INDEX idx_accounts_is_active ON accounts(is_active);

-- Categories
CREATE INDEX idx_categories_workspace_id ON categories(workspace_id);
CREATE INDEX idx_categories_type ON categories(type);

-- Exchange rates
CREATE INDEX idx_exchange_rates_currencies ON exchange_rates(from_currency, to_currency);

-- Audit log
CREATE INDEX idx_audit_log_timestamp ON audit_log(timestamp);
CREATE INDEX idx_audit_log_user_id ON audit_log(user_id);
```

## Stored Procedures

### 1. `create_transaction(p_workspace_id, p_user_id, p_...)`
Handles transaction creation with validation, journal entry generation, and balance updates.

### 2. `post_transaction(p_transaction_id)`
Moves transaction from approved → posted, creates journal entry, updates account balances.

### 3. `reverse_transaction(p_transaction_id, p_reason)`
Creates reversing entry, updates statuses, maintains audit trail.

### 4. `get_account_balance(p_account_id, p_currency)`
Returns current balance for an account.

### 5. `convert_currency_rate(p_from, p_to, p_date)`
Returns exchange rate for a date range.

## Security Checklist

- [ ] RLS enabled on all tables
- [ ] Policy: users can only access their workspace data
- [ ] No anonymous access to financial data
- [ ] Email confirmations required for sign-up
- [ ] Row-level policies tested with different user roles
- [ ] No RLS bypass via SQL injection vectors
- [ ] Service role key used only in serverless functions, never exposed to client
- [ ] All user input validated before database queries
- [ ] Connection pooling configured with appropriate limits
- [ ] SSL enforced for all connections
- [ ] Backup strategy documented and tested