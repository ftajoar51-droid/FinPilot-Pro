import { detectLanguage, parseMultilingualTransaction, classifyIntent } from "./lib/ai-agent"

// Test 1: Bengali transaction
console.log("=== Test 1: Bengali ===")
const bnText = "৫০০ টাকা গ্রéctা বazar er police"
const bnLang = detectLanguage(bnText)
console.log("Language:", bnLang)
const bnParsed = parseMultilingualTransaction(bnText)
console.log("Parsed:", JSON.stringify(bnParsed, null, 2))

// Test 2: English transaction
console.log("\n=== Test 2: English ===")
const enText = "$100 grocery shopping"
const enLang = detectLanguage(enText)
console.log("Language:", enLang)
const enParsed = parseMultilingualTransaction(enText)
console.log("Parsed:", JSON.stringify(enParsed, null, 2))

// Test 3: Banglish transaction
console.log("\n=== Test 3: Banglish ===")
const bgText = "grc 250 tk mobile recharge"
const bgLang = detectLanguage(bgText)
console.log("Language:", bgLang)
const bgParsed = parseMultilingualTransaction(bgText)
console.log("Parsed:", JSON.stringify(bgParsed, null, 2))

// Test 4: Intent classification
console.log("\n=== Test 4: Intent Classification ===")
const testInputs = [
  "৫০০ টাকা গ্রéctা",
  "$100 grocery shopping",
  "grc 250 tk mobile recharge",
  "balance check",
  "reverse that transaction"
]

for (const input of testInputs) {
  console.log(`\n--- "${input}" ---`)
  const result = classifyIntent(input, "personal-001")
  console.log("Intent:", result.intent)
  console.log("Confidence:", result.confidence.toFixed(2))
  console.log("Entities:", JSON.stringify(result.entities, null, 2))
  console.log("Warning:", result.warning)
  console.log("Requires Confirmation:", result.requiresConfirmation)
}
