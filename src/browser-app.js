const profileForm = document.querySelector("#profile-form");
const loanForm = document.querySelector("#loan-form");
const trustSummary = document.querySelector("#trust-summary");
const guidePanel = document.querySelector("#tab-guide");
const checklistPanel = document.querySelector("#tab-checklist");
const glossaryPanel = document.querySelector("#tab-glossary");
const sourceList = document.querySelector("#source-list");
const loanOutput = document.querySelector("#loan-output");
const data = window.HOUSING_POLICY_DATA;

function getValue(profile, field) {
  return profile[field];
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null || value === "") return [];
  return [value];
}

function evaluateCondition(condition, profile) {
  const actual = getValue(profile, condition.field);

  if ("equals" in condition) return actual === condition.equals;
  if ("notEquals" in condition) return actual !== condition.notEquals;
  if ("gte" in condition) return Number(actual) >= condition.gte;
  if ("gt" in condition) return Number(actual) > condition.gt;
  if ("lte" in condition) return Number(actual) <= condition.lte;
  if ("lt" in condition) return Number(actual) < condition.lt;
  if ("includesAny" in condition) {
    const values = asArray(actual);
    return condition.includesAny.some((expected) => values.includes(expected));
  }

  throw new Error(`Unsupported condition in rule: ${JSON.stringify(condition)}`);
}

function evaluateExpression(expression, profile) {
  if (expression.all) return expression.all.every((condition) => evaluateCondition(condition, profile));
  if (expression.any) return expression.any.some((condition) => evaluateCondition(condition, profile));
  return evaluateCondition(expression, profile);
}

function statusRank(status) {
  return {
    "verified-official": 3,
    caution: 2,
    "manual-review-needed": 1
  }[status] ?? 0;
}

function buildTrustSummary(steps) {
  const sourceMap = new Map();

  for (const step of steps) {
    for (const source of step.sources) sourceMap.set(source.id, source);
  }

  const sources = [...sourceMap.values()].sort((a, b) => a.agency.localeCompare(b.agency) || a.title.localeCompare(b.title));
  const checkedDates = sources.map((source) => source.lastCheckedByUs).filter(Boolean).sort();

  return {
    sourceCount: sources.length,
    sources,
    lastCheckedEarliest: checkedDates[0] ?? null,
    lastCheckedLatest: checkedDates.at(-1) ?? null,
    statuses: [...new Set(steps.map((step) => step.status))]
  };
}

function evaluateHousingPath(profile, policyData) {
  const factsById = new Map(policyData.facts.map((fact) => [fact.id, fact]));
  const sourcesById = new Map(policyData.sources.map((source) => [source.id, source]));

  const matchedSteps = policyData.rules
    .filter((rule) => evaluateExpression(rule.when, profile))
    .map((rule) => {
      const facts = rule.outcome.factIds.map((factId) => {
        const fact = factsById.get(factId);
        if (!fact) throw new Error(`Rule ${rule.id} references missing fact ${factId}`);
        return {
          ...fact,
          sources: fact.sourceIds.map((sourceId) => {
            const source = sourcesById.get(sourceId);
            if (!source) throw new Error(`Fact ${fact.id} references missing source ${sourceId}`);
            return source;
          })
        };
      });

      const sourceIds = [...new Set(facts.flatMap((fact) => fact.sourceIds))];
      const sources = sourceIds.map((sourceId) => sourcesById.get(sourceId));

      return {
        ruleId: rule.id,
        title: rule.outcome.title,
        summary: rule.outcome.summary,
        priority: rule.outcome.priority,
        status: rule.outcome.status,
        confidence: facts.every((fact) => fact.confidence === "high") ? "high" : "mixed",
        actions: rule.outcome.actions,
        caveat: rule.outcome.caveat,
        facts,
        sources
      };
    })
    .sort((a, b) => a.priority - b.priority || statusRank(b.status) - statusRank(a.status));

  return {
    profile,
    generatedAt: new Date().toISOString(),
    disclaimer: "This is general guidance based on recorded official sources. It is not legal, financial, tax, valuation, or lending advice. Final eligibility and financing depend on HDB, CPF Board, IRAS, URA, MAS-regulated financial institutions, and/or professional assessment as applicable.",
    steps: matchedSteps,
    trust: buildTrustSummary(matchedSteps)
  };
}

function getCheckedValues(name) {
  return [...document.querySelectorAll(`input[name="${name}"]:checked`)].map((input) => input.value);
}

function getProfile() {
  const formData = new FormData(profileForm);

  return {
    householdType: formData.get("householdType"),
    citizenship: formData.get("citizenship"),
    buyerStatus: formData.get("buyerStatus"),
    loanPreference: formData.get("loanPreference"),
    journeyStage: formData.get("journeyStage"),
    age: Number(formData.get("age")),
    interests: getCheckedValues("interests"),
    needs: getCheckedValues("needs")
  };
}

function getLoanInputs() {
  const formData = new FormData(loanForm);
  return {
    loanAmount: Number(formData.get("loanAmount")),
    loanYears: Number(formData.get("loanYears")),
    hdbRate: Number(formData.get("hdbRate")),
    bankRate: Number(formData.get("bankRate")),
    refiRate: Number(formData.get("refiRate")),
    switchingCosts: Number(formData.get("switchingCosts")),
    firstTimerValue: Number(formData.get("firstTimerValue"))
  };
}

function sourceMeta(source) {
  const updated = source.pageLastUpdated ? `Updated: ${source.pageLastUpdated}` : "Updated: not published on page";
  return `${source.agency} | ${source.sourceType} | ${source.reliability} | ${updated} | Checked: ${source.lastCheckedByUs}`;
}

function formatMoney(value) {
  return new Intl.NumberFormat("en-SG", {
    style: "currency",
    currency: "SGD",
    maximumFractionDigits: 0
  }).format(Number.isFinite(value) ? value : 0);
}

function monthlyPayment(principal, annualRate, years) {
  const months = years * 12;
  const monthlyRate = annualRate / 100 / 12;
  if (!monthlyRate) return principal / months;
  return (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months));
}

function loanScenario(name, principal, annualRate, years, extraCost = 0) {
  const monthly = monthlyPayment(principal, annualRate, years);
  const totalPaid = monthly * years * 12 + extraCost;
  return {
    name,
    annualRate,
    monthly,
    totalInterestAndCosts: totalPaid - principal,
    extraCost
  };
}

function render() {
  if (!data) {
    renderDataError();
    return;
  }

  const result = evaluateHousingPath(getProfile(), data);
  trustSummary.textContent = `${result.steps.length} relevant item(s), split across tabs. ${result.trust.sourceCount} source(s). Checked window: ${result.trust.lastCheckedEarliest ?? "n/a"} to ${result.trust.lastCheckedLatest ?? "n/a"}.`;

  renderGuide(result);
  renderLoanComparison(result);
  renderChecklist(result);
  renderGlossary();
  renderSourceRegistry(result.trust.sources);
}

function renderGuide(result) {
  guidePanel.replaceChildren();

  const heading = document.createElement("div");
  heading.className = "section-heading";
  heading.innerHTML = `
    <h2>Recommended guide</h2>
    <p>Showing the highest-signal steps first. Detailed loan maths, glossary, checklist, and sources live in their own tabs.</p>
  `;
  guidePanel.append(heading);

  const focusSteps = result.steps
    .filter((step) => !["rule-hdb-loan-path", "rule-bank-loan-path", "rule-loan-refinance-planning"].includes(step.ruleId))
    .slice(0, 4);

  for (const step of focusSteps) guidePanel.append(renderCompactStep(step));

  const disclaimer = document.createElement("p");
  disclaimer.className = "disclaimer";
  disclaimer.textContent = result.disclaimer;
  guidePanel.append(disclaimer);
}

function renderCompactStep(step) {
  const section = document.createElement("section");
  section.className = `result result-${step.status}`;

  const status = step.status === "verified-official" ? "Official source" : step.status;
  section.innerHTML = `
    <div class="result-topline">
      <h3>${step.title}</h3>
      <span>${status}</span>
    </div>
    <p>${step.summary}</p>
    <p class="caveat">Caveat: ${step.caveat}</p>
  `;

  return section;
}

function renderLoanComparison(result) {
  const inputs = getLoanInputs();
  const scenarios = [
    loanScenario("HDB loan", inputs.loanAmount, inputs.hdbRate, inputs.loanYears),
    loanScenario("Bank/FI loan", inputs.loanAmount, inputs.bankRate, inputs.loanYears),
    loanScenario("Refinance to FI", inputs.loanAmount, inputs.refiRate, inputs.loanYears, inputs.switchingCosts)
  ];

  const ranked = [...scenarios].sort((a, b) => a.totalInterestAndCosts - b.totalInterestAndCosts);
  const best = ranked[0];
  const hdb = scenarios[0];
  const refi = scenarios[2];
  const refiSavingsVsHdb = hdb.totalInterestAndCosts - refi.totalInterestAndCosts;
  const firstTimerRiskApplies = getProfile().buyerStatus === "first-timer";
  const privilegeBuffer = firstTimerRiskApplies ? inputs.firstTimerValue : 0;
  const recommendation = refiSavingsVsHdb > inputs.switchingCosts && refiSavingsVsHdb > privilegeBuffer
    ? "Refinance looks mathematically attractive on these inputs, but only after lender approval and lock-in checks."
    : "Do not rush the refinance or purchase decision; the savings do not clearly beat switching cost and first-timer privilege value on these inputs.";

  loanOutput.replaceChildren();

  const summary = document.createElement("div");
  summary.className = "loan-summary";
  summary.innerHTML = `
    <h2>Optimal refinance read</h2>
    <p><strong>${recommendation}</strong></p>
    <p>Lowest total interest/cost scenario: <strong>${best.name}</strong>. Estimated refinance savings vs HDB loan: <strong>${formatMoney(refiSavingsVsHdb)}</strong>.</p>
    <p class="caveat">First-timer opportunity-cost guardrail: protect at least ${formatMoney(privilegeBuffer)} before using first-timer privileges on a purchase that may not be worth it.</p>
  `;
  loanOutput.append(summary);

  const table = document.createElement("table");
  table.innerHTML = `
    <thead>
      <tr>
        <th>Path</th>
        <th>Rate</th>
        <th>Monthly</th>
        <th>Total interest + costs</th>
        <th>Notes</th>
      </tr>
    </thead>
    <tbody>
      ${scenarios.map((scenario) => `
        <tr>
          <td>${scenario.name}</td>
          <td>${scenario.annualRate.toFixed(2)}%</td>
          <td>${formatMoney(scenario.monthly)}</td>
          <td>${formatMoney(scenario.totalInterestAndCosts)}</td>
          <td>${loanNote(scenario.name)}</td>
        </tr>
      `).join("")}
    </tbody>
  `;
  loanOutput.append(table);

  const loanFacts = result.steps.filter((step) => ["rule-hdb-loan-path", "rule-bank-loan-path", "rule-loan-refinance-planning", "rule-mas-loan-policy-review"].includes(step.ruleId));
  for (const step of loanFacts) loanOutput.append(renderCompactStep(step));
}

function loanNote(name) {
  if (name === "HDB loan") return "HFE/HDB assessment; concessionary HDB loan path.";
  if (name === "Bank/FI loan") return "Needs lender approval and Letter of Offer.";
  return "One-way from HDB to FI; cannot refinance back with HDB.";
}

function renderChecklist(result) {
  checklistPanel.replaceChildren();

  const items = [
    ["HFE letter", "Apply or confirm HFE before HDB route assumptions.", "hdb-hfe-letter"],
    ["First-timer privilege check", "Decide whether using first-timer status now is worth the grants, priority, and future subsidy trade-off.", "hdb-general-conditions-purchase"],
    ["Loan route", "Compare HDB loan, bank/FI loan, no-loan, and refinance paths before committing.", "hdb-credit-to-finance-flat"],
    ["CPF and cash split", "Separate CPF-eligible payments from cash-only or timing-sensitive payments.", "cpf-using-cpf-for-home"],
    ["Stamp duty", "Model BSD and possible ABSD before assuming affordability.", "iras-bsd"],
    ["Estate/classification", "For new BTO, check Standard/Plus/Prime conditions; use mature/non-mature carefully for older context.", "hdb-oct-2024-bto-framework"],
    ["Market comparison", "Use official resale or URA data for market context, not as a valuation.", "data-gov-hdb-resale-prices"]
  ];

  checklistPanel.innerHTML = `
    <div class="section-heading">
      <h2>Essential checklist</h2>
      <p>Use this as the short operational list. The guide rules decide which items are most relevant to your scenario.</p>
    </div>
  `;

  const list = document.createElement("div");
  list.className = "checklist";
  for (const [title, text, sourceId] of items) {
    const source = data.sources.find((item) => item.id === sourceId);
    const card = document.createElement("label");
    card.className = "check-item";
    card.innerHTML = `
      <input type="checkbox">
      <span>
        <strong>${title}</strong>
        <small>${text}</small>
        <small>${source ? source.agency + " | checked " + source.lastCheckedByUs : "Source pending"}</small>
      </span>
    `;
    list.append(card);
  }
  checklistPanel.append(list);
}

function renderGlossary() {
  const terms = [
    ["HFE", "HDB Flat Eligibility letter. Used to assess HDB flat purchase, grants, and HDB loan eligibility."],
    ["HDB loan", "Housing loan from HDB. Eligibility and amount depend on HDB assessment."],
    ["Bank/FI loan", "Housing loan from a bank or financial institution. Terms depend on lender approval and applicable MAS rules."],
    ["Refinance", "Replacing an existing loan with another loan. For HDB loan to FI, HDB says you cannot subsequently refinance back with HDB."],
    ["First-timer privilege", "HDB treatment that can affect priority, grant/subsidy access, and future housing-subsidy position."],
    ["EHG", "Enhanced CPF Housing Grant. Actual amount depends on HDB assessment and household details."],
    ["Standard / Plus / Prime", "Current BTO classification framework for new projects, replacing mature/non-mature framing for new BTO projects."],
    ["BSD / ABSD", "Buyer stamp duties administered by IRAS. ABSD depends heavily on buyer profile and property count."]
  ];

  glossaryPanel.innerHTML = `
    <div class="section-heading">
      <h2>Glossary</h2>
      <p>Fast lookup for terms that show up across the guide and calculator.</p>
    </div>
  `;

  const grid = document.createElement("div");
  grid.className = "glossary-grid";
  for (const [term, definition] of terms) {
    const item = document.createElement("article");
    item.className = "glossary-item";
    item.innerHTML = `<h3>${term}</h3><p>${definition}</p>`;
    grid.append(item);
  }
  glossaryPanel.append(grid);
}

function renderSourceRegistry(sources) {
  sourceList.replaceChildren();

  for (const source of sources) {
    const item = document.createElement("li");
    const anchor = document.createElement("a");
    anchor.href = source.url;
    anchor.target = "_blank";
    anchor.rel = "noreferrer";
    anchor.textContent = source.title;
    item.append(anchor, document.createElement("br"), sourceMeta(source));
    sourceList.append(item);
  }
}

function renderDataError() {
  trustSummary.className = "error-state";
  trustSummary.innerHTML = `
    <strong>Guidance data did not load.</strong>
    <p>Expected <code>src/policy-data.js</code> to define <code>window.HOUSING_POLICY_DATA</code>.</p>
    <p>Run <code>npm run build:data</code> if the data bundle is missing.</p>
  `;
}

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.remove("is-active"));
    document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.remove("is-active"));
    button.classList.add("is-active");
    document.querySelector(`#tab-${button.dataset.tab}`).classList.add("is-active");
  });
});

profileForm.addEventListener("change", render);
profileForm.addEventListener("input", render);
loanForm.addEventListener("input", render);
render();
