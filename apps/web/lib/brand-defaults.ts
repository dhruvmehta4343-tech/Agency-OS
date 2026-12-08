import type { ComplianceRule } from "@/lib/compliance";

/**
 * Every brand gets its OWN pillars and compliance rules in `brands.settings`.
 * Nothing here is keyed by brand slug: these are only the starting point for a
 * brand whose details could not be scraped yet, plus the one-time seed written
 * when a brand is created.
 */

export const GENERIC_CONTENT_PILLARS: string[] = [
  "Product Education",
  "Brand Story",
  "Social Proof",
  "Behind the Scenes",
  "Offers & Gifting",
  "Festival / Seasonal",
];

export const GENERIC_COMPLIANCE_RULES: ComplianceRule[] = [
  {
    phrase: "100% guaranteed",
    reason:
      "Absolute guarantee is unverifiable and risky under advertising standards.",
    suggestion:
      'Use a bounded, provable claim such as "designed to", "tested for", or a specific measured result.',
    severity: "error",
  },
  {
    phrase: "best in the market",
    reason:
      "Unverified superlative with no source, and off-brand for most clients.",
    suggestion:
      'Replace with a specific differentiator the brand can prove ("lab-verified", "since 2019", "24,000+ farmers trained").',
    severity: "warning",
  },
  {
    phrase: "clinically proven",
    reason:
      "Medical/clinical claim requires documented evidence before publication.",
    suggestion:
      'State the actual proof you hold ("lab-tested", "third-party verified") or drop the clinical framing.',
    severity: "error",
  },
];

/**
 * Better Nutrition's compliance profile, expressed as brand data instead of
 * hardcoded slug branches. Seeded once into brands.settings.compliance_rules
 * for better-nutrition; editable there afterwards.
 *
 * `matchMode: "regex"` lets one rule cover several phrasings ("artificially
 * fortified", "sprayed with vitamins") with a single approved rewrite.
 */
export const BETTER_NUTRITION_PROFILE = {
  pillars: [
    "Biofortified Atta",
    "Low GI Rice",
    "Unpolished Dals",
    "Millets & Grains",
    "XRF Lab Proof",
    "Founder & Farmers",
    "Festival / Seasonal",
  ],
  rules: [
    {
      phrase: "artificially fortified",
      matchMode: "regex",
      pattern:
        "artificially\\s+fortified|chemically\\s+enriched|nutrients\\s+added\\s+in\\s+factory|sprayed\\s+with\\s+vitamins",
      reason: "Fortification confusion — contradicts natural biofortification.",
      suggestion:
        'Use "naturally biofortified at the seed and soil level" and "XRF lab-verified".',
      severity: "error",
    },
    {
      phrase: "cures diabetes",
      matchMode: "regex",
      pattern:
        "cures\\s+diabetes|reverses\\s+diabetes|treats\\s+anemia|prevents\\s+disease|guaranteed\\s+weight\\s+loss|medicine\\s+in\\s+your\\s+roti",
      reason: "Prohibited medical / disease cure claim.",
      suggestion:
        'Frame around "supports daily energy", "steady energy release", or "bridges everyday micronutrient gaps".',
      severity: "error",
    },
    {
      phrase: "best in the world",
      matchMode: "regex",
      pattern:
        "100%\\s+disease-free|best\\s+in\\s+the\\s+world|eliminates\\s+all\\s+deficiencies",
      reason: "Unverified absolute superlative.",
      suggestion:
        'Use verifiable facts: "up to 2X Zinc & Iron", "XRF lab-verified", "24,000+ trained farmers".',
      severity: "error",
    },
  ] satisfies ComplianceRule[],
};

export function brandProfileForSlug(
  slug: string,
): { pillars: string[]; rules: ComplianceRule[] } | null {
  if (slug === "better-nutrition") {
    return {
      pillars: [...BETTER_NUTRITION_PROFILE.pillars],
      rules: BETTER_NUTRITION_PROFILE.rules.map((r) => ({ ...r })),
    };
  }
  return null;
}
