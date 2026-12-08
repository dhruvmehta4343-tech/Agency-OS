export interface ComplianceRule {
  phrase: string;
  reason: string;
  suggestion: string;
  severity?: "error" | "warning";
}

export interface ComplianceFlag {
  severity: "error" | "warning";
  phrase: string;
  reason: string;
  suggestion: string;
}

export interface ComplianceCheckResult {
  status: "PASS" | "NEEDS_REVISION";
  flags: ComplianceFlag[];
}

export function parseBrandComplianceProfile(
  brandSettings?: Record<string, unknown> | null,
  brandSlug?: string,
): { pillars: string[]; rules: ComplianceRule[] } {
  const src = (brandSettings ?? {}) as Record<string, unknown>;

  const rawPillars = Array.isArray(src.pillars)
    ? src.pillars
        .map((p) => (typeof p === "string" ? p.trim() : ""))
        .filter((p) => p.length > 0)
    : [];

  const uniquePillars = Array.from(new Set(rawPillars)).slice(0, 15);
  const pillars =
    uniquePillars.length > 0
      ? uniquePillars
      : brandSlug === "better-nutrition"
        ? CONTENT_PILLAR_OPTIONS
        : [
            "Product Education",
            "Brand Story",
            "Social Proof",
            "Behind the Scenes",
            "Festival / Seasonal",
          ];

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
    });
  }

  return { pillars, rules };
}

export const CONTENT_PILLAR_OPTIONS = [
  "Biofortified Atta",
  "Low GI Rice",
  "Unpolished Dals",
  "Millets & Grains",
  "XRF Lab Proof",
  "Founder & Farmers",
  "Festival / Seasonal",
];

const BANNED_RULES: Array<{
  pattern: RegExp;
  reason: string;
  suggestion: string;
}> = [
  {
    pattern:
      /\b(artificially\s+fortified|chemically\s+enriched|nutrients\s+added\s+in\s+factory|sprayed\s+with\s+vitamins)\b/gi,
    reason: "Fortification confusion — contradicts natural biofortification.",
    suggestion:
      'Use "naturally biofortified at the seed and soil level" and "XRF lab-verified".',
  },
  {
    pattern:
      /\b(cures\s+diabetes|reverses\s+diabetes|treats\s+anemia|prevents\s+disease|guaranteed\s+weight\s+loss|medicine\s+in\s+your\s+roti)\b/gi,
    reason: "Prohibited medical/disease cure claim.",
    suggestion:
      'Frame around "supports daily energy", "steady energy release", or "bridges everyday micronutrient gaps".',
  },
  {
    pattern:
      /\b(100%\s+disease-free|best\s+in\s+the\s+world|eliminates\s+all\s+deficiencies)\b/gi,
    reason: "Unverified absolute superlative.",
    suggestion:
      'Use verifiable facts: "up to 2X Zinc & Iron", "XRF lab-verified", "24,000+ trained farmers".',
  },
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function runBrandComplianceCheck(
  brandSlug: string,
  fields: {
    title?: string | null;
    hook?: string | null;
    script_body?: string | null;
    caption?: string | null;
  },
  customRules: ComplianceRule[] = [],
): ComplianceCheckResult {
  const flags: ComplianceFlag[] = [];

  if (brandSlug !== "better-nutrition" && customRules.length === 0) {
    return { status: "PASS", flags: [] };
  }

  const combined = [
    fields.title ?? "",
    fields.hook ?? "",
    fields.script_body ?? "",
    fields.caption ?? "",
  ]
    .join("\n")
    .trim();

  if (combined) {
    if (brandSlug === "better-nutrition") {
      for (const rule of BANNED_RULES) {
        const matches = combined.match(rule.pattern);
        if (matches) {
          for (const phrase of matches) {
            flags.push({
              severity: "error",
              phrase,
              reason: rule.reason,
              suggestion: rule.suggestion,
            });
          }
        }
      }
    }

    const seenFlags = new Set(flags.map((f) => f.phrase.toLowerCase()));
    for (const rule of customRules) {
      if (!rule.phrase) continue;
      const pattern = new RegExp(`\\b${escapeRegex(rule.phrase)}\\b`, "gi");
      const matches = combined.match(pattern);
      if (matches) {
        for (const matched of matches) {
          if (seenFlags.has(matched.toLowerCase())) continue;
          seenFlags.add(matched.toLowerCase());
          flags.push({
            severity: rule.severity ?? "error",
            phrase: matched,
            reason: rule.reason,
            suggestion: rule.suggestion,
          });
        }
      }
    }
  }

  const hasErrors = flags.some((f) => f.severity === "error");
  return {
    status: hasErrors || flags.length > 0 ? "NEEDS_REVISION" : "PASS",
    flags,
  };
}
