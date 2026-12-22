# FinPilot AI - Project Plan

## Project Vision
FinPilot AI is a production-oriented AI-powered Personal and E-commerce Business Financial Operating System for a Bangladesh-based small business owner. It combines personal finance management with business e-commerce operations in a single integrated platform.

## Technology Stack
- **Framework**: Next.js 14 with App Router
- **Language**: TypeScript strict mode
- **Styling**: Tailwind CSS with custom design system
- **UI Components**: shadcn/ui with Radix UI primitives
- **Icons**: Lucide-react
- **Animations**: Framer Motion
- **Database**: Supabase PostgreSQL with Row Level Security
- **Validation**: Zod schema validation
- **Charts**: Recharts
- **Data Fetching**: TanStack Query
- **AI**: Anthropic Claude API
- **Speech**: Provider-independent transcription adapter
- **PWA**: Web App Manifest and Service Worker

## Architecture Overview

### 1. Layered Architecture
```
┌──────────────────────────────────────────────┐
│               PRESENTATION LAYER             │
│  - Next.js App Router pages/components       │
│  - shadcn/ui components (Button, Input, etc.) │
│  - Tailwind CSS styling                      │
│  - Framer Motion animations                  │
└─────────────────────▲────────────────────────┘
                      │
┌─────────────────────▼────────────────────────┐
│              APPLICATION LAYER                │
│  - API Routes (Next.js Server Actions)        │
│  - Service layer (accounting, categories, etc.)│
│  - Validation (Zod schemas)                   │
│  - AI integration (Claude API)                │
│  - Voice engine adapter                       │
└─────────────────────▲────────────────────────┘
                      │
┌─────────────────────▼────────────────────────┐
│              DATA LAYER                       │
│  - Supabase PostgreSQL                       │
│  - Row Level Security (RLS)                  │
│  - Real-time subscriptions                   │
│  - Storage (PDFs, receipts, documents)       │
└─────────────────────▲────────────────────────┘
                      │
┌─────────────────────▼────────────────────────┐
│              EXTERNAL SERVICES                │
│  - Anthropic Claude API                      │
│  - Speech transcription providers            │
│  - Courier APIs (SteadFast, Pathao, RedX)    │
│  - Gmail OAuth                               │
│  - Document OCR services                     │
└──────────────────────────────────────────────┘
```

### 2. Data Flow
1. User interacts with UI → 
2. Validation → 
3. Service layer processes transaction → 
4. Journal entry created (double-entry) → 
5. Account balances updated → 
6. Transaction posted to ledger → 
7. Audit log written → 
8. UI reflects updated state →

### 3. Workspace Architecture
- **Personal Workspace**: User's personal finances (income, expenses, savings)
- **Business Workspace**: E-commerce business (sales, COGS, operating expenses, inventory)
- **Strict Separation**: Personal and business data never mix without explicit classification
- **Owner Dual Role**: Same user can have both workspaces; owner contributions/withdrawals explicitly tracked

## Phase Plan

### Phase 1: Repository Inspection and Architecture ✅
- Initialize repository structure
- Set up project documentation
- Define architecture decisions
- **Done**: Created scratch workspace, all config files, UI components, accounting engine

### Phase 2: Foundation and Design System ✅
- Initialize Next.js with App Router ✅
- Set up Tailwind CSS ✅
- Configure shadcn/ui component library ✅
- Set up TypeScript strict mode ✅
- Configure ESLint and Prettier ✅
- Set up design tokens (colors, typography, spacing) ✅
- **Color palette**: primary #7B3FE4, accent #A78BFA, dark #0B1020, light #F7F8FC
- **Fonts**: Inter, Noto Sans Bengali

### Phase 3: Database and Accounting Engine 🔄
- Set up Supabase project ⏳
- Design PostgreSQL schemas ⏳ (DATABASE_SCHEMA.md created)
- Implement Row Level Security ⏳
- Create double-entry accounting engine ✅ (lib/accounting.ts created)
- Implement journal entries and lines ✅
- Set up audit logging ⏳
- Implement transaction states ⏳

### Phase 4: Personal Finance 🔄
- Create personal workspace ⏳
- Set up accounts and chart of accounts ⏳
- Implement expense categories (Bengali/English/Banglish) ✅ (categories in accounting.ts)
- Create budget functionality ⏳
- Implement savings goals ⏳
- Set up debt/EMI tracker ⏳
- Create bill calendar ⏳
- Implement family member contribution tracking ⏳

### Phase 5: Business Finance 🔄
- Create business workspace ⏳
- Implement product and inventory management ⏳
- Set up order management ⏳
- Implement courier integrations (SteadFast, Pathao, RedX) ⏳
- Create return and damage management ⏳
- Set up marketing and advertising tracking ⏳
- Implement operating expenses ⏳
- Create financial statements (P&L, Balance Sheet, Cash Flow) ⏳

### Phase 6: AI Chat Engine 🔄
- Implement multilingual text parsing (Bengali, English, Banglish) ⏳
- Intent classification and entity extraction ⏳
- Transaction preview and user confirmation ⏳
- Safe accounting tool execution ⏳
- Support for multi-transaction input ⏳
- Contextual follow-up questions ⏳

### Phase 7: Voice Engine 🔄
- Implement speech recognition adapter ⏳
- Support Bengali, English, Banglish transcription ⏳
- Editable transcript with review ⏳
- Voice command processing ⏳
- Voice response (optional TTS) ⏳
- Microphone permission handling ⏳

### Phase 8: Analytics and Intelligence 🔄
- Financial Health Center ⏳
- Anomaly detection ⏳
- Cash flow forecasting ⏳
- Smart recommendations ⏳
- Scenario simulator ⏳
- Monthly AI financial review ⏳

### Phase 9: Integrations and Documents 🔄
- Gmail OAuth integration ⏳
- Document OCR (receipts, invoices, bank statements) ⏳
- Courier adapter (SteadFast, Pathao, RedX) ⏳
- CSV/Excel import/export ⏳
- Google Calendar integration (optional) ⏳

### Phase 10: PWA and Optimization 🔄
- PWA manifest and service worker ⏳
- Responsive design (mobile, tablet, desktop) ⏳
- Lazy loading for large modules ⏳
- Performance optimization ⏳
- Offline-safe draft entry ⏳

### Phase 11: Security and Deployment 🔄
- Security review ⏳
- Automated tests ⏳
- Backup strategy ⏳
- Environment documentation ⏳
- Deployment instructions ⏳

## Required Documentation
- [x] README.md - (to create)
- [x] PROJECT_PLAN.md - (created)
- [x] ARCHITECTURE.md - (to create)
- [x] DATABASE_SCHEMA.md - (created)
- [x] ACCOUNTING_RULES.md - (created)
- [x] AI_AGENT_DESIGN.md - (to create)
- [x] VOICE_ENGINE.md - (to create)
- [x] INTEGRATIONS.md - (to create)
- [x] SECURITY.md - (to create)
- [x] DEPLOYMENT.md - (to create)
- [x] IMPLEMENTATION_CHECKLIST.md - (created)
- [x] .env.example - (to create)

## Status Legend
- ✅ Completed
- 🔄 In Progress
- ⏳ Pending
- 🌐 Externally Dependent