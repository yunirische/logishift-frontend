import { act, renderHook } from "@testing-library/react";
import { getTenantBilling } from "../../services/api";
import { useTenantBillingSummary } from "../useTenantBillingSummary";
import type { TenantBillingSummary } from "../../types";

vi.mock("../../services/api", () => ({ getTenantBilling: vi.fn() }));

it("reads the server at the expiry boundary and again on focus", async () => {
  vi.useFakeTimers();
  try {
    const active: TenantBillingSummary = {
      current_plan: null,
      subscription_expires_at: null,
      last_payment: null,
      commercial_version: 2,
      server_time: "2026-12-21T11:59:59Z",
      entitlement: { source: "trial", status: "active", starts_at: null, expires_at: "2026-12-21T12:00:00Z" },
      shift_access: { create: true, finish_open: true },
    };
    const expired: TenantBillingSummary = {
      ...active,
      server_time: "2026-12-21T12:00:00Z",
      entitlement: { source: "restricted", status: "restricted", starts_at: null, expires_at: null },
      restricted: true,
      shift_access: { create: false, finish_open: true },
    };
    const load = vi.mocked(getTenantBilling);
    load.mockResolvedValueOnce(active).mockResolvedValue(expired);
    const { result } = renderHook(() => useTenantBillingSummary());
    await act(async () => {});
    expect(result.current.billing?.shift_access?.create).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(1000).then(() => undefined));
    expect(result.current.billing?.shift_access).toEqual({ create: false, finish_open: true });
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(load).toHaveBeenCalledTimes(3);
  } finally {
    vi.useRealTimers();
  }
});
