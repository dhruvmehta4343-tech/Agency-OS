import { describe, expect, it } from "vitest";
import { PIPELINE_STAGES, STAGE_MAP } from "@/lib/constants";

describe("PIPELINE_STAGES palette", () => {
  it("covers every ContentStatus", () => {
    expect(PIPELINE_STAGES).toHaveLength(8);
    expect(STAGE_MAP["idea"]).toBeDefined();
    expect(STAGE_MAP["published"]).toBeDefined();
  });

  it("contains no violet/purple classes", () => {
    for (const stage of PIPELINE_STAGES) {
      expect(`${stage.badgeClass} ${stage.dotClass}`).not.toMatch(
        /purple|violet|fuchsia/i
      );
    }
  });

  it("all eight stages are visually distinct", () => {
    const badges = PIPELINE_STAGES.map((s) => s.badgeClass);
    expect(new Set(badges).size).toBe(8);
  });
});
