import { afterEach, describe, expect, it, vi } from "vitest";
import { PUBLIC_TARIFFS } from "../tariffs";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("public commercial offer", () => {
  it.each(["", "false", "TRUE"])("keeps the legacy offer with flag %j", async (flag) => {
    vi.stubEnv("VITE_COMMERCIAL_V2_TRIAL_ENABLED", flag);
    const { publicTrialEnabled, publicOfferTariffs } = await import("../publicOffer");
    expect(publicTrialEnabled).toBe(false);
    expect(publicOfferTariffs).toEqual(PUBLIC_TARIFFS);
  });

  it("uses the B4 public trial and price grid without changing legacy billing tariffs", async () => {
    vi.stubEnv("VITE_COMMERCIAL_V2_TRIAL_ENABLED", "true");
    const { publicTrialEnabled, publicOfferTariffs } = await import("../publicOffer");
    expect(publicTrialEnabled).toBe(true);
    expect(publicOfferTariffs.map(({ code, priceMonthly, meta }) => [code, priceMonthly, meta])).toEqual([
      ["trial", 0, "30 суток"],
      ["start", 1490, "5 / 10 / 5"],
      ["business", 2990, "10 / 25 / 15"],
      ["company", 4990, "20 / 50 / 30"],
      ["individual", 0, "без ограничений"],
    ]);
    const { PUBLIC_TARIFFS: billingTariffs } = await import("../tariffs");
    expect(billingTariffs.map(({ code, priceMonthly }) => [code, priceMonthly])).toEqual([
      ["free", 0],
      ["start", 2900],
      ["business", 4900],
      ["company", 8900],
      ["individual", 0],
    ]);
  });
});
