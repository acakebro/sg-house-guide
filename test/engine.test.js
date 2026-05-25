import assert from "node:assert/strict";
import test from "node:test";
import { evaluateHousingPath, loadPolicyData, validatePolicyData } from "../src/engine.js";

test("policy data has no broken source or fact references", () => {
  assert.deepEqual(validatePolicyData(loadPolicyData()), []);
});

test("single Singapore Citizen aged 35 sees singles route and HFE guidance", () => {
  const result = evaluateHousingPath({
    householdType: "single",
    citizenship: "sc",
    age: 35,
    buyerStatus: "first-timer",
    loanPreference: "not-sure",
    journeyStage: "planning",
    interests: ["bto", "hdb-resale"],
    needs: ["eligibility", "cpf", "loans", "downpayment", "estate-classification"]
  });

  const titles = result.steps.map((step) => step.title);
  assert.ok(titles.includes("Start with HDB eligibility and HFE"));
  assert.ok(titles.includes("Review the HDB singles route"));
  assert.ok(titles.includes("Check first-timer grant and priority pathways"));
  assert.ok(titles.includes("Compare the HDB loan path"));
  assert.ok(titles.includes("Compare the bank loan path"));
  assert.ok(titles.includes("Use Standard, Plus, and Prime for new BTO projects"));
  assert.ok(titles.includes("Use resale process plus market comparison"));
  assert.ok(result.trust.sources.every((source) => ["official", "manual review needed"].includes(source.reliability)));
});

test("single under 35 gets caution instead of age-35 route", () => {
  const result = evaluateHousingPath({
    householdType: "single",
    citizenship: "sc",
    age: 34,
    buyerStatus: "first-timer",
    loanPreference: "not-sure",
    journeyStage: "planning",
    interests: ["bto"],
    needs: ["eligibility"]
  });

  assert.ok(result.steps.some((step) => step.ruleId === "rule-single-under-35"));
  assert.ok(!result.steps.some((step) => step.ruleId === "rule-single-sg-citizen-35-plus"));
});

test("private property interest routes to URA market data and stamp duty on buying", () => {
  const result = evaluateHousingPath({
    householdType: "couple",
    citizenship: "sc",
    age: 38,
    buyerStatus: "existing-owner",
    loanPreference: "bank-loan",
    journeyStage: "buying",
    interests: ["private-condo"],
    needs: ["private-market-data", "stamp-duty"]
  });

  const titles = result.steps.map((step) => step.title);
  assert.ok(titles.includes("Use URA data for private and EC market checks"));
  assert.ok(titles.includes("Model BSD and ABSD early"));
});

test("explicit HDB loan preference includes HDB loan path", () => {
  const result = evaluateHousingPath({
    householdType: "family",
    citizenship: "sc",
    age: 36,
    buyerStatus: "first-timer",
    loanPreference: "hdb-loan",
    journeyStage: "planning",
    interests: ["bto"],
    needs: ["loans"]
  });

  assert.ok(result.steps.some((step) => step.ruleId === "rule-hdb-loan-path"));
});
