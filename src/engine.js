import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateHousingPath as evaluateWithData, validatePolicyData as validateWithData } from "./evaluator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, relativePath), "utf8"));
}

export function loadPolicyData() {
  const sources = readJson("data/source-registry.json");
  const facts = readJson("data/facts.json");
  const rules = readJson("data/rules.json");

  return { sources, facts, rules };
}

export function evaluateHousingPath(profile, data = loadPolicyData()) {
  return evaluateWithData(profile, data);
}

export function validatePolicyData(data = loadPolicyData()) {
  return validateWithData(data);
}
