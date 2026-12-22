import { requireEffectiveDate } from "./commercialV2EffectiveDate";

const enabled = import.meta.env.VITE_COMMERCIAL_V2_TRIAL_ENABLED === "true";
const configuredDate = import.meta.env.VITE_COMMERCIAL_V2_EFFECTIVE_DATE;
export const commercialV2EffectiveDate =
  enabled || configuredDate ? requireEffectiveDate(configuredDate) : undefined;
export const commercialV2LegalEnabled = enabled;
