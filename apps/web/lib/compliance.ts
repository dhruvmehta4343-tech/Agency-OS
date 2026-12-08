export interface ComplianceRule {
  phrase: string;
  reason: string;
  suggestion: string;
  severity?: "error" | "warning";
  /**
   * "phrase" (default) matches the rule text as whole words.
   * "regex" matches `pattern` instead, so one rule can cover several phrasings.
   */
  matchMode?: "phrase" | "regex";
  pattern?: string;
}

export interface ComplianceFlag {
  severity: "error" | "warning";
  phrase: string;
  reason: string;
  suggestion: string;
}

import {
  GENERIC_COMPLIANCE_RULES,
  GENERIC_CONTENT_PILLARS,
} from "@/lib/brand-defaults";

export interface ComplianceCheckResult {
  status: "PASS" | "NEEDS_REVISION";
  flags: ComplianceFlag[];
}

/**
 * Reads a brand's OWN pillars and compliance rules from brands.settings.
 * There is no per-slug branching here: a brand that has no pillars yet falls
 * back to the generic defaults, never to another brand's pillars.
 */
export function parseBrandComplianceProfile(
  brandSettings?: Record<string, unknown> | null,
): { pillars: string[]; rules: ComplianceRule[] } {
  const src = (brandSettings ?? {}) as Record<string, unknown>;

  const rawPillars = Array.isArray(src.pillars)
    ? src.pillars
        .map((p) => (typeof p === "string" ? p.trim() : ""))
        .filter((p) => p.length > 0)
    : [];

  const uniquePillars = Array.from(new Set(rawPillars)).slice(0, 15);
  const pillars = uniquePillars.length > 0 ? uniquePillars : GENERIC_CONTENT_PILLARS;

  const rawRules = Array.isArray(src.compliance_rules)
    ? src.compliance_rules
    : [];

  const rules: ComplianceRule[] = [];
  const seen = new Set<string>();

  for (const item of rawRules) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const phrase =
      typeof obj.phrase === "string" ? obj.phrase.trim().slice(0, 120) : "";
    const reason =
      typeof obj.reason === "string" ? obj.reason.trim().slice(0, 240) : "";
    const suggestion =
      typeof obj.suggestion === "string"
        ? obj.suggestion.trim().slice(0, 240)
        : "";
    const matchMode = obj.matchMode === "regex" ? "regex" : "phrase";
    const pattern =
      matchMode === "regex" && typeof obj.pattern === "string"
        ? obj.pattern.trim()
        : "";
    if (matchMode === "regex" && !pattern) continue;
    if (!phrase || !reason) continue;
    const key = phrase.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    rules.push({
      phrase,
      reason,
      suggestion:
        suggestion || "Rephrase to align with verified brand guidelines.",
      severity: obj.severity === "warning" ? "warning" : "error",
      ...(matchMode === "regex" ? { matchMode, pattern } : {}),
    });
  }

  return { pillars, rules };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function rulePattern(rule: ComplianceRule): RegExp | null {
  try {
    if (rule.matchMode === "regex" && rule.pattern) {
      return new RegExp(rule.pattern, "gi");
    }
    return new RegExp(`\\b${escapeRegex(rule.phrase)}\\b`, "gi");
  } catch {
    return null;
  }
}

/**
 * Brand-agnostic check. Every brand is checked against its own rules plus the
 * generic floor — a brand with no scraped rules is no longer an automatic PASS.
 */
export function runBrandComplianceCheck(
  fields: {
    title?: string | null;
    hook?: string | null;
    script_body?: string | null;
    caption?: string | null;
  },
  brandRules: ComplianceRule[] = [],
): ComplianceCheckResult {
  const flags: ComplianceFlag[] = [];

  const combined = [
    fields.title ?? "",
    fields.hook ?? "",
    fields.script_body ?? "",
    fields.caption ?? "",
  ]
    .join("\n")
    .trim();

  if (combined) {
    const seenFlags = new Set<string>();
    for (const rule of [...GENERIC_COMPLIANCE_RULES, ...brandRules]) {
      const pattern = rulePattern(rule);
      if (!pattern) continue;
      const matches = combined.match(pattern);
      if (!matches) continue;
      for (const matched of matches) {
        const key = matched.toLowerCase();
        if (seenFlags.has(key)) continue;
        seenFlags.add(key);
        flags.push({
          severity: rule.severity ?? "error",
          phrase: matched,
          reason: rule.reason,
          suggestion: rule.suggestion,
        });
      }
    }
  }

  return {
    status: flags.length > 0 ? "NEEDS_REVISION" : "PASS",
    flags,
  };
}
