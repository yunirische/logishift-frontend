import React from "react";
import {
  PUBLIC_LEGAL_LINKS,
  SUPPORT_EMAIL,
  SUPPORT_EMAIL_HREF,
  SUPPORT_TELEGRAM_URL,
} from "../config/legal";
import { ANALYTICS_CONSENT_OPEN_EVENT } from "../config/analytics";
import { isMarketingHostname } from "../config/demo";

type LegalLinksProps = {
  className?: string;
  supportClassName?: string;
  linksClassName?: string;
  compact?: boolean;
  showSupport?: boolean;
  showCookieSettings?: boolean;
};

const linkBaseClass =
  "text-slate-500 transition-colors hover:text-[#041627]";
const anchorClassName =
  "inline-flex w-fit flex-none items-center justify-start";

const LegalLinks: React.FC<LegalLinksProps> = ({
  className = "",
  supportClassName = "",
  linksClassName = "",
  compact = false,
  showSupport = true,
  showCookieSettings = typeof window !== "undefined" && isMarketingHostname(window.location.hostname),
}) => {
  const defaultLinksClass = compact
    ? `mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm ${linkBaseClass}`
    : `mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm ${linkBaseClass}`;

  return (
    <div className={className}>
      {showSupport && (
        <div
          className={
            supportClassName ||
            `flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm ${linkBaseClass}`
          }
        >
          <a href={SUPPORT_EMAIL_HREF} className={anchorClassName}>
            {SUPPORT_EMAIL}
          </a>
          <a
            href={SUPPORT_TELEGRAM_URL}
            target="_blank"
            rel="noreferrer"
            className={anchorClassName}
          >
            Написать в поддержку
          </a>
        </div>
      )}
      <div className={linksClassName || defaultLinksClass}>
        {PUBLIC_LEGAL_LINKS.map((link) => (
          <a key={link.href} href={link.href} className={anchorClassName}>
            {link.label}
          </a>
        ))}
        {showCookieSettings && (
          <button
            type="button"
            className={anchorClassName}
            onClick={() =>
              window.dispatchEvent(new Event(ANALYTICS_CONSENT_OPEN_EVENT))
            }
          >
            Настройки cookies
          </button>
        )}
      </div>
    </div>
  );
};

export default LegalLinks;
