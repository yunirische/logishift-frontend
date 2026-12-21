import { Dispatch, SetStateAction, useCallback, useEffect, useRef, useState } from "react";
import { getTenantBilling } from "../services/api";
import { TenantBillingSummary } from "../types";

type UseTenantBillingSummaryOptions = {
  autoLoad?: boolean;
};

type UseTenantBillingSummaryResult = {
  billing: TenantBillingSummary | null;
  isLoading: boolean;
  error: string | null;
  refreshBilling: () => Promise<TenantBillingSummary | null>;
  setBilling: Dispatch<SetStateAction<TenantBillingSummary | null>>;
};

const DEFAULT_ERROR_MESSAGE = "Не удалось загрузить данные по тарифу.";

export const useTenantBillingSummary = (
  options: UseTenantBillingSummaryOptions = {}
): UseTenantBillingSummaryResult => {
  const { autoLoad = true } = options;
  const [billing, setBilling] = useState<TenantBillingSummary | null>(null);
  const [isLoading, setIsLoading] = useState(autoLoad);
  const [error, setError] = useState<string | null>(null);
  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refreshBilling = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    if (isMountedRef.current) {
      setIsLoading(true);
      setError(null);
    }

    try {
      const billingData = await getTenantBilling();
      if (isMountedRef.current && requestId === requestIdRef.current) {
        setBilling(billingData);
      }
      return requestId === requestIdRef.current ? billingData : null;
    } catch (error) {
      if (isMountedRef.current && requestId === requestIdRef.current) {
        if (error instanceof Error && error.message) {
          setError(error.message);
        } else {
          setError(DEFAULT_ERROR_MESSAGE);
        }
      }
      return null;
    } finally {
      if (isMountedRef.current && requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!autoLoad) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    void refreshBilling();
  }, [autoLoad, refreshBilling]);

  useEffect(() => {
    if (!autoLoad) return;
    const onFocus = () => { void refreshBilling(); };
    window.addEventListener("focus", onFocus);
    const serverTime = Date.parse(billing?.server_time ?? "");
    const nextBoundary = Math.min(...[
      billing?.trial?.starts_at,
      billing?.trial?.expires_at,
      billing?.entitlement?.expires_at,
    ].map(date => Date.parse(date ?? "") - serverTime).filter(delay => delay > 0));
    const timer = Number.isFinite(nextBoundary)
      ? window.setTimeout(onFocus, Math.min(nextBoundary, 2_147_483_647))
      : undefined;
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearTimeout(timer);
    };
  }, [autoLoad, billing, refreshBilling]);

  return {
    billing,
    isLoading,
    error,
    refreshBilling,
    setBilling,
  };
};
