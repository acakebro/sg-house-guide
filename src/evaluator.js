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
  if (expression.all) {
    return expression.all.every((condition) => evaluateCondition(condition, profile));
  }

  if (expression.any) {
    return expression.any.some((condition) => evaluateCondition(condition, profile));
  }

  return evaluateCondition(expression, profile);
}

function statusRank(status) {
  return {
    "verified-official": 3,
    caution: 2,
    "manual-review-needed": 1
  }[status] ?? 0;
}

export function evaluateHousingPath(profile, data) {
  const factsById = new Map(data.facts.map((fact) => [fact.id, fact]));
  const sourcesById = new Map(data.sources.map((source) => [source.id, source]));

  const matchedSteps = data.rules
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

function buildTrustSummary(steps) {
  const sourceMap = new Map();

  for (const step of steps) {
    for (const source of step.sources) {
      sourceMap.set(source.id, source);
    }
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

export function validatePolicyData(data) {
  const errors = [];
  const sourceIds = new Set(data.sources.map((source) => source.id));
  const factIds = new Set(data.facts.map((fact) => fact.id));

  for (const source of data.sources) {
    for (const key of ["agency", "title", "url", "lastCheckedByUs", "sourceType", "reliability"]) {
      if (!source[key]) errors.push(`Source ${source.id} is missing ${key}`);
    }
  }

  for (const fact of data.facts) {
    if (!fact.claim) errors.push(`Fact ${fact.id} is missing claim`);
    if (!fact.status) errors.push(`Fact ${fact.id} is missing status`);
    if (!fact.caveat) errors.push(`Fact ${fact.id} is missing caveat`);
    for (const sourceId of fact.sourceIds ?? []) {
      if (!sourceIds.has(sourceId)) errors.push(`Fact ${fact.id} references missing source ${sourceId}`);
    }
  }

  for (const rule of data.rules) {
    for (const factId of rule.outcome.factIds ?? []) {
      if (!factIds.has(factId)) errors.push(`Rule ${rule.id} references missing fact ${factId}`);
    }
    if (!rule.outcome.caveat) errors.push(`Rule ${rule.id} is missing outcome caveat`);
    if (!rule.outcome.status) errors.push(`Rule ${rule.id} is missing outcome status`);
  }

  return errors;
}
