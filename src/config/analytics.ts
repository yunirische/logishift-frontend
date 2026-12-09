import { isMarketingHostname, MARKETING_HOSTNAME } from "./demo";
import { getMarketingPath, marketingPages } from "./marketingPages";

export const ANALYTICS_CONSENT_STORAGE_KEY = "logishift.analytics-consent.v1";
export const ANALYTICS_CONSENT_ACCEPTED = "accepted";
export const ANALYTICS_CONSENT_REJECTED = "rejected";
export const ANALYTICS_CONSENT_OPEN_EVENT = "logishift:analytics-consent-open";
export const YANDEX_METRIKA_ID = 110142109;
export const VK_ADS_PIXEL_ID = "3805967";

export type AnalyticsConsentChoice =
  | typeof ANALYTICS_CONSENT_ACCEPTED
  | typeof ANALYTICS_CONSENT_REJECTED;

export const PUBLIC_MARKETING_ANALYTICS_PATHS = new Set(["/", ...marketingPages.map(getMarketingPath)]);

export const isPublicMarketingAnalyticsPath = (pathname: string): boolean =>
  PUBLIC_MARKETING_ANALYTICS_PATHS.has(pathname);

export const isYandexMetrikaAllowedContext = (
  hostname: string,
  pathname: string
): boolean =>
  isMarketingHostname(hostname) && isPublicMarketingAnalyticsPath(pathname);

export const isVkAdsPixelAllowedContext = (
  hostname: string,
  pathname: string,
  protocol: string
): boolean =>
  protocol === "https:" && hostname === MARKETING_HOSTNAME && pathname === "/";
