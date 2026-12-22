/**
 * FinPilot AI - Analytics and Intelligence Engine
 *
 * Provides financial health metrics, anomaly detection,
 * cash flow forecasting, smart recommendations, and scenario simulation.
 */

import { Transaction, TransactionState, AccountType, Category, Workspace } from "./accounting"
import { calculateNetProfit, calculateCashFlow } from "./accounting"

// ============================================================
// FINANCIAL HEALTH METRICS
// ============================================================

/**
 * Financial health score components
 */
export type HealthScoreComponent =
  | "liquidity"
  | "solvency"
  | "profitability"
  | "efficiency"
  | "growth"

export interface HealthScore {
  overall: number // 0-100
  components: Record<HealthScoreComponent, number>
  details: string[]
  lastUpdated: Date
}

/**
 * Calculate comprehensive financial health score.
 * Returns overall score (0-100) and component breakdown.
 */
export function calculateFinancialHealth(
  transactions: Transaction[],
  workspaceId: string,
  accounts: Map<string, Account>
): HealthScore {
  const now = new Date()
  const recentTransactions = transactions.filter(
    tx => tx.workspaceId === workspaceId &&
    new Date(tx.date) >= new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) // last 30 days
  )

  // Component 1: Liquidity (current ratio approximation)
  let liquidityScore = 50 // baseline
  const currentAssets = recentTransactions
    .filter(tx => tx.category === AccountType.ASSET || tx.category === AccountType.REVENUE)
    .reduce((sum, tx) => sum + tx.amount, 0)
  const currentLiabilities = recentTransactions
    .filter(tx => tx.category.startsWith("expense") || tx.category === AccountType.EXPENSE)
    .reduce((sum, tx) => sum + tx.amount, 0)

  if (currentLiabilities > 0) {
    const ratio = currentAssets / currentLiabilities
    liquidityScore = Math.min(100, Math.max(0, 50 + (ratio - 1) * 25)) // 0-100 scale
  }

  // Component 2: Profitability
  const profitData = calculateNetProfit(transactions, workspaceId)
  let profitabilityScore = 50 // baseline
  if (profitData.grossSales > 0) {
    const profitMargin = profitData.netProfit / profitData.grossSales
    profitabilityScore = Math.min(100, Math.max(0, 50 + profitMargin * 100))
  }

  // Component 3: Solvency (debt vs assets)
  let solvencyScore = 50 // baseline
  const totalAssets = recentTransactions
    .filter(tx => tx.category === AccountType.ASSET)
    .reduce((sum, tx) => sum + tx.amount, 0)
  const totalDebt = recentTransactions
    .filter(tx => tx.category === AccountType.DEBT || tx.category === AccountType.EXPENSE && /debt|loan|borrow/i.test(tx.description || "").toLowerCase())
    .reduce((sum, tx) => sum + tx.amount, 0)

  if (totalAssets + totalDebt > 0) {
    const debtToAssetRatio = totalDebt / (totalAssets + totalDebt)
    solvencyScore = Math.min(100, Math.max(0, 100 - debtToAssetRatio * 100))
  }

  // Component 4: Efficiency (expense/revenue ratio)
  let efficiencyScore = 50 // baseline
  const totalRevenue = recentTransactions
    .filter(tx => tx.category === AccountType.SALES || tx.category === AccountType.REVENUE || tx.category === AccountType.INCOME)
    .reduce((sum, tx) => sum + tx.amount, 0)
  const totalExpenses = recentTransactions
    .filter(tx => tx.category.startsWith("expense") || tx.category === AccountType.EXPENSE)
    .reduce((sum, tx) => sum + tx.amount, 0)

  if (totalRevenue > 0) {
    const expenseRatio = totalExpenses / totalRevenue
    efficiencyScore = Math.min(100, Math.max(0, 100 - expenseRatio * 100))
  }

  // Component 5: Growth (positive net profit trend)
  let growthScore = 50 // baseline
  // Compare last 15 days vs previous 15 days
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const fifteenDaysAgo = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000)

  const recent15Days = recentTransactions.filter(tx => new Date(tx.date) >= fifteenDaysAgo)
  const previous15Days = transactions.filter(tx =>
    new Date(tx.date) >= thirtyDaysAgo && new Date(tx.date) < fifteenDaysAgo && tx.workspaceId === workspaceId
  )

  const recentRevenue = recent15Days
    .filter(tx => tx.category === AccountType.SALES || tx.category === AccountType.REVENUE || tx.category === AccountType.INCOME)
    .reduce((sum, tx) => sum + tx.amount, 0)
  const previousRevenue = previous15Days
    .filter(tx => tx.category === AccountType.SALES || tx.category === AccountType.REVENUE || tx.category === AccountType.INCOME)
    .reduce((sum, tx) => sum + tx.amount, 0)

  if (previousRevenue > 0) {
    const growthRate = (recentRevenue - previousRevenue) / previousRevenue
    growthScore = Math.min(100, Math.max(0, 50 + growthRate * 100))
  }

  // Overall score (weighted average)
  const overall = Math.round((liquidityScore * 0.2 + profitabilityScore * 0.3 + solvencyScore * 0.2 + efficiencyScore * 0.15 + growthScore * 0.15) * 100) / 100

  const components: Record<HealthScoreComponent, number> = {
    liquidity: liquidityScore,
    profitability: profitabilityScore,
    solvency: solvencyScore,
    efficiency: efficiencyScore,
    growth: growthScore,
  }

  // Details
  const details: string[] = []
  if (liquidityScore >= 80) details.push("Good liquidity position")
  else if (liquidityScore < 50) details.push("⚠️ Low liquidity - monitor cash flow")

  if (profitabilityScore >= 80) details.push("Strong profitability")
  else if (profitabilityScore < 50) details.push("⚠️ Operating at a loss")

  if (solvencyScore >= 80) details.push("Healthy solvency position")
  else if (solvencyScore < 50) details.push("⚠️ High debt relative to assets")

  if (efficiencyScore >= 80) details.push("Efficient operations")
  else if (efficiencyScore < 50) details.push("⚠️ High expense ratio")

  if (growthScore >= 80) details.push("Positive growth trajectory")
  else if (growthScore < 50) details.push("⚠️ Declining trend")

  return {
    overall,
    components,
    details,
    lastUpdated: now,
  }
}

// ============================================================
// ANOMALY DETECTION
// ============================================================

/**
 * Anomaly type classification
 */
export type AnomalyType = "spike" | "drop" | "outlier" | "pattern_change" | "seasonal_expected"

/**
 * Detected anomaly
 */
export interface Anomaly {
  id: string
  type: AnomalyType
  severity: "low" | "medium" | "high" | "critical"
  title: string
  description: string
  affectedTransactionId?: string
  affectedAmount: number
  expectedRange: { min: number; max: number }
  actualValue: number
  date: string
  suggestedAction?: string
}

/**
 * Detect anomalies in transaction data.
 * Identifies unusual spikes, drops, outliers, and pattern changes.
 */
export function detectAnomalies(
  transactions: Transaction[],
  workspaceId: string,
  sensitivity: number = 2 // standard deviations for detection
): Anomaly[] {
  const anomalies: Anomaly[] = []
  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const periodTransactions = transactions.filter(
    tx => tx.workspaceId === workspaceId && new Date(tx.date) >= thirtyDaysAgo
  ).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

  if (periodTransactions.length < 3) return anomalies

  // Group transactions by day and category
  const dailyTotals = new Map<string, number>()
  const dailyExpenses = new Map<string, number>()
  const dailyRevenue = new Map<string, number>()

  for (const tx of periodTransactions) {
    const day = tx.date.split("T")[0]
    const amount = tx.amount / 100 // convert from minor units to major

    dailyTotals.set(day, (dailyTotals.get(day) || 0) + amount)

    if (tx.category.startsWith("expense") || tx.category === AccountType.EXPENSE) {
      dailyExpenses.set(day, (dailyExpenses.get(day) || 0) + amount)
    }

    if (tx.category === AccountType.SALES || tx.category === AccountType.REVENUE || tx.category === AccountType.INCOME) {
      dailyRevenue.set(day, (dailyRevenue.get(day) || 0) + amount)
    }
  }

  // Detect daily amount spikes/drops
  const amounts = Array.from(dailyTotals.values()).sort()
  if (amounts.length >= 3) {
    const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length
    const variance = amounts.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / amounts.length
    const stdDev = Math.sqrt(variance || 1)

    for (const [day, total] of dailyTotals.entries()) {
      const zScore = Math.abs(total - mean) / (stdDev || 1)
      if (zScore > sensitivity) {
        const isSpike = total > mean
        anomalies.push({
          id: `anom_${day}_${Math.random().toString(36).substr(2, 9)}`,
          type: isSpike ? "spike" : "drop",
          severity: zScore > 3 ? "critical" : zScore > 2.5 ? "high" : "medium",
          title: isSpike ? "Unusual transaction spike detected" : "Unusual transaction drop detected",
          description: `Daily total of ৳${total.toFixed(2)} is ${zScore.toFixed(1)} standard deviations ${isSpike ? "above" : "below"} the average ৳${mean.toFixed(2)}`,
          affectedAmount: total,
          expectedRange: {
            min: Math.max(0, mean - sensitivity * stdDev),
            max: mean + sensitivity * stdDev,
          },
          actualValue: total,
          date: day,
          suggestedAction: isSpike
            ? "Review large expenses - verify legitimacy"
            : "Investigate sudden drop in activity",
        })
      }
    }
  }

  // Detect expense anomalies (days with unusually high expenses)
  for (const [day, expenseTotal] of dailyExpenses.entries()) {
    const revenueTotal = dailyRevenue.get(day) || 0
    // Flag days where expenses exceed revenue (potential cash flow issue)
    if (revenueTotal > 0 && expenseTotal > revenueTotal * 1.5) {
      anomalies.push({
        id: `anom_exp_${day}_${Math.random().toString(36).substr(2, 9)}`,
        type: "outlier",
        severity: expenseTotal > revenueTotal * 3 ? "critical" : "high",
        title: "High expense day detected",
        description: `Expenses of ৳${expenseTotal.toFixed(2)} significantly exceed revenue of ৳${revenueTotal.toFixed(2)} on ${day}`,
        affectedAmount: expenseTotal,
        expectedRange: { min: 0, max: revenueTotal * 0.5 },
        actualValue: expenseTotal,
        date: day,
        suggestedAction: "Review expense categories - ensure business vs personal separation",
      })
    }
  }

  // Detect large individual transactions (top 5% by amount)
  const allAmounts = periodTransactions.map(tx => tx.amount / 100)
  if (allAmounts.length > 0) {
    const sorted = [...allAmounts].sort((a, b) => b - a)
    const thresholdIndex = Math.max(1, Math.floor(allAmounts.length * 0.95))
    const largeThreshold = sorted[thresholdIndex]

    for (const tx of periodTransactions) {
      const amountInMajor = tx.amount / 100
      if (amountInMajor >= largeThreshold * 1.5) { // 50% above the 95th percentile
        anomalies.push({
          id: `anom_large_${tx.id}_${Math.random().toString(36).substr(2, 9)}`,
          type: "outlier",
          severity: amountInMajor >= largeThreshold * 3 ? "critical" : "high",
          title: "Unusually large transaction detected",
          description: `Transaction ৳${amountInMajor.toFixed(2)} (${tx.category}) is ${((amountInMajor / largeThreshold - 1) * 100).toFixed(0)}% above normal threshold`,
          affectedAmount: amountInMajor,
          expectedRange: { min: 0, max: largeThreshold },
          actualValue: amountInMajor,
          date: tx.date.split("T")[0],
          counterparty: tx.counterparty,
          suggestedAction: "Verify large transaction - confirm with receipt/invoice",
        })
      }
    }
  }

  // Sort by severity (critical first)
  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 }
  anomalies.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity])

  return anomalies
}

// ============================================================
// CASH FLOW FORECASTING
// ============================================================

/**
 * Cash flow forecast projection
 */
export interface CashFlowForecast {
  date: string
  projectedInflow: number
  projectedOutflow: number
  netCashFlow: number
  cumulativeBalance: number
}

/**
 * Generate cash flow forecast for the next N days.
 */
export function generateCashFlowForecast(
  transactions: Transaction[],
  workspaceId: string,
  days: number = 30
): CashFlowForecast[] {
  const now = new Date()
  const recentTransactions = transactions.filter(
    tx => tx.workspaceId === workspaceId
  ).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

  // Calculate daily averages from recent data
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const recent = recentTransactions.filter(
    tx => new Date(tx.date) >= thirtyDaysAgo
  )

  const dailyInflow = recent
    .filter(tx => tx.category === AccountType.SALES || tx.category === AccountType.REVENUE || tx.category === AccountType.INCOME)
    .reduce((sum, tx) => sum + (tx.amount / 100), 0) / 30

  const dailyOutflow = recent
    .filter(tx => tx.category.startsWith("expense") || tx.category === AccountType.EXPENSE)
    .reduce((sum, tx) => sum + (tx.amount / 100), 0) / 30

  // Get current balance from posted transactions
  const postedTransactions = recent.filter(
    tx => tx.status === TransactionState.POSTED || tx.status === TransactionState.APPROVED
  )
  const currentBalance = postedTransactions
    .filter(tx => tx.currency === "BDT")
    .reduce((sum, tx) => sum + (tx.amount / 100), 0)

  const forecast: CashFlowForecast[] = []
  let cumulative = currentBalance

  for (let i = 0; i < days; i++) {
    const forecastDate = new Date(now.getTime() + i * 24 * 60 * 60 * 1000)
    const dateStr = forecastDate.toISOString().split("T")[0]

    const projectedInflow = dailyInflow
    const projectedOutflow = dailyOutflow
    const net = projectedInflow - projectedOutflow
    cumulative += net

    forecast.push({
      date: dateStr,
      projectedInflow: Math.round(projectedInflow * 100) / 100,
      projectedOutflow: Math.round(projectedOutflow * 100) / 100,
      netCashFlow: Math.round(net * 100) / 100,
      cumulativeBalance: Math.round(cumulative * 100) / 100,
    })
  }

  return forecast
}

// ============================================================
// SMART RECOMMENDATIONS
// ============================================================

/**
 * Recommendation type
 */
export type RecommendationType =
  | "optimize_expenses"
  | "improve_cash_flow"
  | "consolidate_debt"
  | "invest_savings"
  | "tax_preparation"
  | "budget_adjustment"

export interface Recommendation {
  id: string
  type: RecommendationType
  priority: "low" | "medium" | "high" | "critical"
  title: string
  description: string
  potentialSavings?: number
  actionableSteps: string[]
  estimatedImpact: "low" | "medium" | "high"
  createdAt: Date
}

/**
 * Generate smart financial recommendations based on transaction data.
 */
export function generateRecommendations(
  transactions: Transaction[],
  workspaceId: string,
  healthScore: HealthScore
): Recommendation[] {
  const recommendations: Recommendation[] = []
  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const periodTransactions = transactions.filter(
    tx => tx.workspaceId === workspaceId && new Date(tx.date) >= thirtyDaysAgo
  )

  // Expense optimization
  const expenseTransactions = periodTransactions.filter(
    tx => tx.category.startsWith("expense") || tx.category === AccountType.EXPENSE
  )

  byCategory = new Map<string, number>()
  for (const tx of expenseTransactions) {
    const cat = tx.category || "misc"
    byCategory.set(cat, (byCategory.get(cat) || 0) + (tx.amount / 100))
  }

  byCategory.forEach((amount, category) => {
    if (amount > 5000) { // Significant expense category
      recommendations.push({
        id: `rec_optimize_${category}_${Math.random().toString(36).substr(2, 9)}`,
        type: "optimize_expenses",
        priority: amount > 20000 ? "high" : "medium",
        title: `Review ${category} expenses`,
        description: ` ${category} expenses total ৳${amount.toFixed(2)} over 30 days - consider optimization`,
        potentialSavings: Math.round(amount * 0.1 * 100) / 100, // 10% potential savings
        actionableSteps: [
          `Review ${category} spending patterns`,
          "Identify non-essential expenses",
          "Negotiate better rates with vendors",
        ],
        estimatedImpact: amount > 20000 ? "high" : "medium",
        createdAt: now,
      })
    }
  })

  // Cash flow improvement
  const posted = periodTransactions.filter(
    tx => tx.status === TransactionState.POSTED || tx.status === TransactionState.APPROVED
  )
  const revenueTx = posted.filter(
    tx => tx.category === AccountType.SALES || tx.category === AccountType.REVENUE || tx.category === AccountType.INCOME
  )
  const expenseTx = posted.filter(
    tx => tx.category.startsWith("expense") || tx.category === AccountType.EXPENSE
  )

  const totalRevenue = revenueTx.reduce((sum, tx) => sum + (tx.amount / 100), 0)
  const totalExpenses = expenseTx.reduce((sum, tx) => sum + (tx.amount / 100), 0)

  if (totalExpenses > 0 && totalRevenue / totalExpenses < 1.5) {
    recommendations.push({
      id: `rec_cashflow_${Math.random().toString(36).substr(2, 9)}`,
      type: "improve_cash_flow",
      priority: "high",
      title: "Improve cash flow ratio",
      description: `Current revenue-to-expense ratio is ${(totalRevenue / totalExpenses).toFixed(2)}:1 - aim for 2:1 or higher`,
      potentialSavings: Math.round(totalExpenses * 0.2 * 100) / 100,
      actionableSteps: [
        "Identify top 3 expense categories for reduction",
        "Set up automatic savings transfer",
        "Review payment terms with clients",
      ],
      estimatedImpact: "high",
      createdAt: now,
    })
  }

  // Budget adjustment recommendation based on health score
  if (healthScore.components.liquidity < 50) {
    recommendations.push({
      id: `rec_liquidity_${Math.random().toString(36).substr(2, 9)}`,
      type: "budget_adjustment",
      priority: "high",
      title: "Improve liquidity position",
      description: "Liquidity score is below 50 - consider adjusting budget priorities",
      potentialSavings: Math.round((100 - healthScore.overall) * 500 * 100) / 100,
      actionableSteps: [
        "Pause non-essential spending for 30 days",
        "Account receivable follow-up",
        "Build 30-day cash reserve target",
      ],
      estimatedImpact: "medium",
      createdAt: now,
    })
  }

  // Sort by priority (critical > high > medium > low)
  const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 }
  recommendations.sort((a, b) => priorityOrder[b.priority] - priorityOrder[a.priority])

  return recommendations
}

// ============================================================
// SCENARIO SIMULATOR
// ============================================================

/**
 * Scenario type
 */
export type ScenarioType = "expense_reduction" | "revenue_increase" | "payment_delay" | "new_client" | "one_time_income"

/**
 * Scenario result showing impact of what-if analysis
 */
export interface ScenarioResult {
  scenarioType: ScenarioType
  description: string
  originalNetProfit: number
  newNetProfit: number
  netProfitChange: number
  netProfitChangePercentage: number
  impactOnCashFlow: number
  recommendedAction: string
}

/**
 * Run what-if scenario analysis.
 */
export function runScenario(
  transactions: Transaction[],
  workspaceId: string,
  scenario: ScenarioType,
  parameters: Record<string, number>
): ScenarioResult {
  const netProfit = calculateNetProfit(transactions, workspaceId)
  const originalGrossSales = netProfit.grossSales
  const originalTotalExpenses = netProfit.totalOperatingExpenses
  const originalNetProfitValue = netProfit.netProfit

  let newGrossSales = originalGrossSales
  let newTotalExpenses = originalTotalExpenses

  switch (scenario) {
    case "expense_reduction":
      const reductionPercent = parameters.reductionPercent || 0.1 // default 10%
      newTotalExpenses = originalTotalExpenses * (1 - reductionPercent)
      break

    case "revenue_increase":
      const revenueIncreasePercent = parameters.revenueIncreasePercent || 0.2 // default 20%
      newGrossSales = originalGrossSales * (1 + revenueIncreasePercent)
      break

    case "payment_delay":
      // Delaying revenue collection doesn't change net profit, just timing
      // but we'll show the impact on cash flow
      const delayDays = parameters.delayDays || 30
      // No change to profit figures, but note cash flow impact
      break

    case "new_client":
      const newClientRevenue = parameters.newClientRevenue || 50000
      newGrossSales = originalGrossSales + newClientRevenue
      break

    case "one_time_income":
      const oneTimeIncome = parameters.oneTimeIncome || 10000
      newGrossSales = originalGrossSales + oneTimeIncome
      break

    default:
      // No changes
      break
  }

  const newNetProfit = newGrossSales - newTotalExpenses
  const netProfitChange = newNetProfit - originalNetProfitValue
  const netProfitChangePercentage = originalNetProfitValue !== 0
    ? (netProfitChange / Math.abs(originalNetProfitValue)) * 100
    : 0

  const impactOnCashFlow = scenario === "payment_delay" ? -Math.round((originalGrossSales * 0.3) * 100) / 100 : 0 // estimated 30% of revenue delayed

  return {
    scenarioType: scenario,
    description: getScenarioDescription(scenario, parameters),
    originalNetProfit: Math.round(originalNetProfitValue * 100) / 100,
    newNetProfit: Math.round(newNetProfit * 100) / 100,
    netProfitChange: Math.round(netProfitChange * 100) / 100,
    netProfitChangePercentage: Math.round(netProfitChangePercentage * 100) / 100,
    impactOnCashFlow: Math.round(impactOnCashFlow * 100) / 100,
    recommendedAction: getScenarioRecommendation(scenario, netProfitChange),
  }
}

function getScenarioDescription(scenario: ScenarioType, params: Record<string, number>): string {
  switch (scenario) {
    case "expense_reduction":
      return `Reduce expenses by ${(params.reductionPercent || 0.1) * 100}%`
    case "revenue_increase":
      return `Increase revenue by ${(params.revenueIncreasePercent || 0.2) * 100}%`
    case "payment_delay":
      return `Delay revenue collection by ${params.delayDays || 30} days`
    case "new_client":
      return `Acquire new client adding ৳${(params.newClientRevenue || 50000).toLocaleString()}/month`
    case "one_time_income":
      return `Add one-time income of ৳${(params.oneTimeIncome || 10000).toLocaleString()}`
    default:
      return "Scenario analysis"
  }
}

function getScenarioRecommendation(scenario: ScenarioType, netProfitChangePercentage: number): string {
  switch (scenario) {
    case "expense_reduction":
      return netProfitChangePercentage > 0
        ? "Implement gradual expense reductions for sustainable improvement"
        : "Review which expenses can be reduced without affecting operations"
    case "revenue_increase":
      return "Focus on high-margin products/services and customer acquisition"
    case "payment_delay":
      return "Consider the cash flow impact - ensure you can cover obligations during delay period"
    case "new_client":
      return "Develop onboarding process and set clear payment terms upfront"
    case "one_time_income":
      return "Allocate portion of windfall to savings or debt reduction for maximum benefit"
    default:
      return "Continue current financial strategy"
  }
}

// ============================================================
// MONTHLY AI FINANCIAL REVIEW
// ============================================================

/**
 * Monthly review summary
 */
export interface MonthlyReview {
  month: string
  workspaceId: string
  totalTransactions: number
  totalRevenue: number
  totalExpenses: number
  netProfit: number
  topExpenseCategories: Array<{ category: string; amount: number }>
  topRevenueCategories: Array<{ category: string; amount: number }>
  cashFlow: number
  anomaliesDetected: number
  recommendations: Recommendation[]
  healthScore: HealthScore
  generatedAt: Date
}

/**
 * Generate a monthly AI financial review.
 */
export function generateMonthlyReview(
  transactions: Transaction[],
  workspaceId: string,
  month: string
): MonthlyReview {
  const now = new Date()
  const dateParts = month.split("-")
  const targetMonth = parseInt(dateParts[0])
  const targetYear = parseInt(dateParts[1] || now.getFullYear().toString())

  const monthStart = new Date(targetYear, targetMonth - 1, 1)
  const monthEnd = new Date(targetYear, targetMonth, 0)

  const periodTransactions = transactions.filter(
    tx => tx.workspaceId === workspaceId &&
    new Date(tx.date) >= monthStart && new Date(tx.date) <= monthEnd
  )

  const totalTransactions = periodTransactions.length

  const revenueTransactions = periodTransactions.filter(
    tx => tx.category === AccountType.SALES || tx.category === AccountType.REVENUE || tx.category === AccountType.INCOME
  )
  const expenseTransactions = periodTransactions.filter(
    tx => tx.category.startsWith("expense") || tx.category === AccountType.EXPENSE
  )

  const totalRevenue = revenueTransactions.reduce((sum, tx) => sum + (tx.amount / 100), 0)
  const totalExpensesValue = expenseTransactions.reduce((sum, tx) => sum + (tx.amount / 100), 0)
  const netProfitValue = totalRevenue - totalExpensesValue

  // Top expense categories
  const expenseByCategory = new Map<string, number>()
  for (const tx of expenseTransactions) {
    const cat = tx.category || "misc"
    expenseByCategory.set(cat, (expenseByCategory.get(cat) || 0) + (tx.amount / 100))
  }

  const topExpenseCategories = Array.from(expenseByCategory.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, amount]) => ({ category, amount }))

  // Top revenue categories
  const revenueByCategory = new Map<string, number>()
  for (const tx of revenueTransactions) {
    const cat = tx.category || "misc"
    revenueByCategory.set(cat, (revenueByCategory.get(cat) || 0) + (tx.amount / 100))
  }

  const topRevenueCategories = Array.from(revenueByCategory.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, amount]) => ({ category, amount }))

  // Cash flow for the month
  const posted = periodTransactions.filter(
    tx => tx.status === TransactionState.POSTED || tx.status === TransactionState.APPROVED
  )
  const cashFlow = posted.reduce((sum, tx) => {
    const isRevenue = tx.category === AccountType.SALES || tx.category === AccountType.REVENUE || tx.category === AccountType.INCOME
    return isRevenue ? sum + (tx.amount / 100) : sum - (tx.amount / 100)
  }, 0)

  // Detect anomalies
  const anomalies = detectAnomalies(periodTransactions, workspaceId)

  // Generate recommendations
  const healthScore = calculateFinancialHealth(periodTransactions, workspaceId, new Map())
  const recommendations = generateRecommendations(periodTransactions, workspaceId, healthScore)

  return {
    month,
    workspaceId,
    totalTransactions,
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    totalExpenses: Math.round(totalExpensesValue * 100) / 100,
    netProfit: Math.round(netProfitValue * 100) / 100,
    topExpenseCategories,
    topRevenueCategories,
    cashFlow: Math.round(cashFlow * 100) / 100,
    anomaliesDetected: anomalies.length,
    recommendations,
    healthScore,
    generatedAt: now,
  }
}