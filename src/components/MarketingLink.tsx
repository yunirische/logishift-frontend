import { useEffect, useRef } from "react";
import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { getAttributionNavigationUrl } from "../lib/attribution";
import { getAttributionSessionNavigationUrl } from "../lib/demoRegistrationHandoff";
import { recordCurrentPublicFunnelEvent } from "../lib/demoFunnelEvents";
import { assignLocation } from "../services/navigation";

type MarketingLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "onClick" | "onAuxClick"> & {
  href: string;
  action?: "demo" | "registration" | "login";
};

export function MarketingLink({ action, href, ...props }: MarketingLinkProps) {
  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button > 1 || event.altKey) return;
    if (action === "demo" || action === "registration") {
      const type = action === "demo" ? "landing_demo_clicked" : "landing_registration_clicked";
      void recordCurrentPublicFunnelEvent(type).catch(() => undefined);
    }
    const destination = action === "login"
      ? getAttributionNavigationUrl(href)
      : getAttributionSessionNavigationUrl(href);
    if (event.button === 1 || event.metaKey || event.ctrlKey || event.shiftKey) {
      event.currentTarget.href = destination;
      return;
    }
    event.preventDefault();
    assignLocation(destination);
  }

  return <a {...props} href={href} onClick={navigate} onAuxClick={navigate} />;
}

export function useMarketingPageView() {
  const viewRecorded = useRef(false);
  useEffect(() => {
    if (viewRecorded.current) return;
    viewRecorded.current = true;
    void recordCurrentPublicFunnelEvent("landing_viewed").catch(() => undefined);
  }, []);
}
