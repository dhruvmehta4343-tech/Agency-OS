---

### 2. `brands/better-nutrition/skills/compliance-check.md`

```markdown
---
name: compliance-check
description: Audits ad scripts, captions, hooks, and client reports for Better Nutrition brand accuracy and FSSAI/medical claim safety.
---

# Skill: Better Nutrition Compliance & Fact-Check Gate

## When to Use
Run this check on every generated ad script, hook, caption, and report **before** moving a `content_items` record to `client_review`.

## 1. Banned Claims & Phrases (HARD FAIL)
Reject and rewrite any draft containing:
- **Fortification Confusion:** "artificially fortified", "chemically enriched", "nutrients added in factory", "sprayed with vitamins".
- **Medical / Disease Claims:** "cures diabetes", "reverses diabetes", "treats anemia", "prevents disease", "guaranteed weight loss", "medicine in your roti".
- **Absolute / Unverified Claims:** "100% disease-free", "best in the world", "eliminates all deficiencies".

## 2. Approved Terminology (USE THESE INSTEAD)
- **Process:** "naturally biofortified at the seed and soil level", "grown inside the grain", "Non-GMO biofortified seeds".
- **Testing:** "XRF lab-verified", "TriNutrimax Protocol", "tested for 20+ essential nutrients and screened for 10+ heavy metals".
- **Health Framing:** "supports daily energy and immunity", "steady energy release" (for Low GI Rice), "helps bridge everyday micronutrient gaps".
- **Product Craft:** "stone-milled (chakki) atta", "100% unpolished dals", "zero artificial polish or color".

## 3. Product-Specific Claim Verification
Cross-check against `brands/better-nutrition/products.json`:
- **Biofortified Wheat Atta:** Up to 2X Zinc & Iron, ~12g protein per 100g, stone-milled whole grain.
- **Biofortified Low GI Rice:** 2X Zinc, high protein, Low Glycemic Index.
- **Unpolished Dals:** 100% unpolished, no oil/color polish, heavy-metal screened.
- **Farmer Network:** 24,000+ trained farmers with QR-code pack traceability.

## 4. Audit Output Format
When auditing a draft, return:
- **Status:** `PASS` or `NEEDS_REVISION`
- **Flags:** Bullet list of exact phrases that violated a rule and why.
- **Suggested Fix:** Compliant rewrite preserving the original hook and tone