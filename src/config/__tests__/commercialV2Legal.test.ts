import { afterEach, describe, expect, it, vi } from "vitest";

const date = "2027-01-15";
const offerVersion = "offer-cv2-1@2027-01-15";
const paymentVersion = "payment-and-refund-cv2-1@2027-01-15";

async function loadLegal(enabled: boolean, effectiveDate = date) {
  vi.resetModules();
  vi.stubEnv("VITE_COMMERCIAL_V2_TRIAL_ENABLED", String(enabled));
  vi.stubEnv("VITE_COMMERCIAL_V2_EFFECTIVE_DATE", effectiveDate);
  return import("../legal");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Commercial V2 legal release", () => {
  it("uses the legacy set by default and has no unpublished V2 route", async () => {
    const legal = await loadLegal(false, "");
    expect(legal.REQUIRED_CONSENT_VERSIONS.offer).toBe("2026-06-25");
    expect(legal.getLegalDocument("offer")).toEqual(legal.getLegalDocument("offer", "2026-06-25"));
    expect(legal.getLegalDocument("offer", offerVersion)).toBeUndefined();
  });

  it("preserves the approved text, legacy archive and stable consent versions", async () => {
    const legal = await loadLegal(true);
    const { commercialV2LegalText } = await import("../commercialV2LegalText");
    expect(legal.REQUIRED_CONSENT_VERSIONS).toEqual({
      offer: offerVersion, privacy_policy: "2026-06-25", personal_data: "2026-06-25",
    });
    expect(legal.getLegalRevisionHref("offer", offerVersion)).toBe(`/offer/${offerVersion}`);
    const offer = legal.getLegalDocument("offer", offerVersion)!;
    const payment = legal.getLegalDocument("payment-and-refund", paymentVersion)!;
    expect(legal.getLegalDocument("offer")).toEqual(offer);
    expect(legal.getLegalDocument("payment-and-refund")).toEqual(payment);
    expect(offer.revisionLabel).toContain("15.01.2027");
    expect(payment.revisionLabel).toBe(offer.revisionLabel);
    for (const [document, paragraphs] of [
      [offer, commercialV2LegalText.offer.tariffSection],
      [payment, [...commercialV2LegalText.paymentAndRefund.tariffSection, commercialV2LegalText.paymentAndRefund.paidPeriodParagraph]],
    ] as const) {
      expect(document.sections.flatMap(section => section.paragraphs ?? [])).toEqual(expect.arrayContaining([...paragraphs]));
      const archive = legal.getLegalDocument(document.key, "2026-06-25")!;
      expect(archive.revisionLabel).toBeUndefined();
      expect(archive.sections.flatMap(section => section.paragraphs ?? [])).not.toContain(paragraphs[0]);
      expect(document.sections.flatMap(section => section.paragraphs ?? []).find(p => p.includes("до 3 календарных дней")))
        .toMatch(/^Для компаний с прежними условиями/);
    }
    expect(payment.sections.find(section => section.title === "7. Возвраты"))
      .toEqual(legal.getLegalDocument("payment-and-refund", "2026-06-25")!.sections.find(section => section.title === "7. Возвраты"));
    expect(legal.getLegalDocument("offer", "offer-cv2-1@2027-01-16")).toBeUndefined();

    const off = await loadLegal(false);
    expect(off.getLegalDocument("offer", offerVersion)).toEqual(offer);
    expect(off.getLegalDocument("payment-and-refund", paymentVersion)).toEqual(payment);
    expect(off.getLegalDocument("offer")).toEqual(off.getLegalDocument("offer", "2026-06-25"));
  });

  it.each(["", "2027-02-29", "15.01.2027"])("rejects invalid activation date %j", async (invalid) => {
    await expect(loadLegal(true, invalid)).rejects.toThrow("valid effective date");
  });
});
