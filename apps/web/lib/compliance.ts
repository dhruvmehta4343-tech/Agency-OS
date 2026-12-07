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

export function runBrandComplianceCheck(
  brandSlug: string,
  fields: {
    title?: string | null;
    hook?: string | null;
    script_body?: string | null;
    caption?: string | null;
  },
): ComplianceCheckResult {
  const flags: ComplianceFlag[] = [];

  if (brandSlug !== "better-nutrition") {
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

  const caption = (fields.caption ?? "").trim();
  if (caption) {
    if (/[.,!?;:]/.test(caption)) {
      flags.push({
        severity: "warning",
        phrase: "Caption punctuation",
        reason:
          "Hinglish short-form captions should avoid punctuation marks.",
        suggestion:
          "Strip trailing periods/commas/question marks and break into 2-5 word lines.",
      });
    }

    const longLines = caption
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && line.split(/\s+/).length > 6);

    if (longLines.length > 0) {
      flags.push({
        severity: "warning",
        phrase: longLines[0].slice(0, 40),
        reason: "Hinglish frame line exceeds 5-6 words.",
        suggestion: "Split caption frames into crisp 2-5 word lines.",
      });
    }
  }

  const hasErrors = flags.some((f) => f.severity === "error");
  return {
    status: hasErrors || flags.length > 0 ? "NEEDS_REVISION" : "PASS",
    flags,
  };
}
