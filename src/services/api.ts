import { API_ENDPOINTS, API_BASE_URL } from "../constants";
import type { OwnerTrafficReport, TrafficWindow } from "../types";
import {
  User,
  AnalyticsUsage,
  AnalyticsTrend,
  AnalyticsDriver,
  AnalyticsInsights,
  SubscriptionInfo,
  TenantBillingSummary,
  BillingPaymentSummary,
  BillingCheckoutResponse,
  OwnerSummary,
  OwnerInternalOverview,
  OwnerInternalOverviewWindow,
  OwnerSystemSnapshot,
  OwnerTenantRow,
  OwnerTenantDetail,
} from "../types";
import type { Attribution } from "../lib/attribution";
import type { DemoFunnelEventType, PublicFunnelEventType } from "../lib/demoFunnelEvents";
import { readDemoFunnelSession } from "../lib/demoFunnelSession";

export const TOKEN_KEY = "logishift_auth_token";
export const USER_KEY = "logishift_user_info";
export const AUTH_SESSION_UPDATED_EVENT = "logishift:auth-session-updated";

// Error types for better error handling
export enum ApiErrorType {
  NETWORK = 'NETWORK',
  TIMEOUT = 'TIMEOUT',
  AUTHENTICATION = 'AUTHENTICATION',
  SUBSCRIPTION_EXPIRED = 'SUBSCRIPTION_EXPIRED',
  SERVER = 'SERVER',
  UNKNOWN = 'UNKNOWN'
}

// Backend error codes (from response.error.code)
export enum BackendErrorCode {
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  DRIVER_SHIFT_OPEN = 'DRIVER_SHIFT_OPEN',
  LIMIT_REACHED = 'LIMIT_REACHED',
  INVALID_TOKEN = 'INVALID_TOKEN',
  MISSING_TOKEN = 'MISSING_TOKEN',
  AUTH_ERROR = 'AUTH_ERROR',
  SUBSCRIPTION_EXPIRED = 'SUBSCRIPTION_EXPIRED',
  CHECKOUT_PRICE_CHANGED = 'CHECKOUT_PRICE_CHANGED',
  PAID_PLAN_CHANGE_NOT_ALLOWED = 'PAID_PLAN_CHANGE_NOT_ALLOWED',
  PAYMENT_VERIFICATION_PENDING = 'PAYMENT_VERIFICATION_PENDING',
  PAID_RENEWAL_NOT_AVAILABLE = 'PAID_RENEWAL_NOT_AVAILABLE',
  CHECKOUT_CREATE_REJECTED = 'CHECKOUT_CREATE_REJECTED',
}

// Backend error response structure
export interface BackendErrorResponse {
  error?: string;
  code?: BackendErrorCode;
  detail?: string;
  message?: string;
}

export interface ApiError extends Error {
  type: ApiErrorType;
  status?: number;
  backendCode?: BackendErrorCode; // Backend error code if available
}

export type ShiftFileType = "start" | "end" | "invoice";

const createApiError = (message: string, type: ApiErrorType, status?: number, backendCode?: BackendErrorCode): ApiError => {
  const error = new Error(message) as ApiError;
  error.type = type;
  error.status = status;
  error.backendCode = backendCode;
  return error;
};

const parseBackendErrorPayload = async (
  response: Response
): Promise<BackendErrorResponse> => {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return {};
  }

  try {
    const payload = await response.json();
    return payload && typeof payload === "object"
      ? (payload as BackendErrorResponse)
      : {};
  } catch {
    return {};
  }
};

const extractBackendErrorMessage = (
  payload: BackendErrorResponse,
  fallback: string
) => payload.detail || payload.message || payload.error || fallback;

export const getAuthToken = () => localStorage.getItem(TOKEN_KEY);
export const setAuthToken = (token: string) =>
  localStorage.setItem(TOKEN_KEY, token);

export const getUserInfo = (): User | null => {
  const data = localStorage.getItem(USER_KEY);
  if (!data) return null;
  try {
    const user = JSON.parse(data);
    return user;
  } catch {
    return null;
  }
};

export const setUserInfo = (user: User) =>
  localStorage.setItem(USER_KEY, JSON.stringify(user));

const dispatchAuthSessionUpdated = (token: string, user: User | null) => {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(
    new CustomEvent(AUTH_SESSION_UPDATED_EVENT, {
      detail: { token, user },
    })
  );
};

export const applyReplacementAuthSession = (token: string, user?: User | null) => {
  if (!token) {
    return;
  }

  setAuthToken(token);
  const resolvedUser = user ?? getUserInfo();
  if (resolvedUser) {
    setUserInfo(resolvedUser);
  }
  dispatchAuthSessionUpdated(token, resolvedUser);
};

export const clearAuth = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

export const normalizeLoginEmail = (login: string) => login.trim().toLowerCase();

export const loginUser = async (login: string, password: string) => {
  const normalizedLogin = normalizeLoginEmail(login);

  try {
    const response = await fetch(API_ENDPOINTS.AUTH_LOGIN, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login: normalizedLogin, password }),
    });

    if (!response.ok) {
      // Try to get error message from response body
      let errorMessage = "Ошибка авторизации";
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorData.error || errorMessage;
      } catch {
        // If response is not JSON, use status text
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data = await response.json();
    if (data.token) {
      localStorage.setItem(TOKEN_KEY, data.token);
      // В твоем бэкенде данные юзера лежат в data.user
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      return data;
    }
  } catch (err: any) {
    // Re-throw Error objects as-is
    if (err instanceof Error) {
      throw err;
    }
    // Wrap unknown errors
    throw new Error("Ошибка сети. Проверьте подключение к интернету");
  }
};

export const apiRequest = async (endpoint: string, options: any = {}) => {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});

  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const fullUrl = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;

  try {
    const response = await fetch(fullUrl, {
      ...options,
      headers,
      // Add timeout
      signal: AbortSignal.timeout(30000) // 30 seconds
    });

    // Handle authentication errors (401)
    // Backend now returns 401 with error codes: TOKEN_EXPIRED, INVALID_TOKEN, MISSING_TOKEN
    if (response.status === 401) {
      let errorData: any = {};
      try {
        errorData = await response.json();
      } catch {
        // Response is not JSON
      }

      const errorCode = errorData.code as BackendErrorCode;
      // Only clear auth for token-related errors, not for other 401s
      if (errorCode === BackendErrorCode.TOKEN_EXPIRED ||
          errorCode === BackendErrorCode.INVALID_TOKEN ||
          errorCode === BackendErrorCode.MISSING_TOKEN) {
        clearAuth();
        window.location.reload();
        return;
      }

      // For other 401 errors, throw with details
      const errorMessage = errorData.error || errorData.detail || errorData.message || 'Ошибка авторизации';
      throw createApiError(errorMessage, ApiErrorType.AUTHENTICATION, 401, errorCode);
    }

    // Handle subscription expired (403) - do NOT clear auth, analytics should be read-only
    // Backend returns 403 with error code: SUBSCRIPTION_EXPIRED
    if (response.status === 403) {
      let errorMessage = 'Подписка истекла';
      let backendCode: BackendErrorCode | undefined;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorData.error || errorMessage;
        backendCode = (errorData.code || errorData.error) as BackendErrorCode;
      } catch {
        // If response is not JSON, use default message
      }
      throw createApiError(errorMessage, ApiErrorType.SUBSCRIPTION_EXPIRED, 403, backendCode);
    }

    // Handle other HTTP errors
    if (!response.ok) {
      let errorMessage = `HTTP Error ${response.status}`;
      let backendCode: BackendErrorCode | undefined;

      try {
        const errorData = await response.json();
        // Try multiple possible error field names (detail, message, error)
        errorMessage = errorData.detail || errorData.message || errorData.error || errorMessage;
        backendCode = errorData.code as BackendErrorCode;
      } catch {
        // If response is not JSON, use status text
        errorMessage = response.statusText || errorMessage;
      }

      throw createApiError(errorMessage, ApiErrorType.SERVER, response.status, backendCode);
    }

    // Handle empty responses
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      return response.json();
    } else {
      return response.text();
    }

  } catch (error) {
    // Handle network errors
    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        throw createApiError('Превышено время ожидания запроса', ApiErrorType.TIMEOUT);
      }
      if (error.message.includes('Failed to fetch')) {
        throw createApiError('Ошибка сети. Проверьте подключение к интернету', ApiErrorType.NETWORK);
      }
      // Re-throw ApiError as-is
      if ('type' in error) {
        throw error;
      }
    }

    throw error;
  }
};

// Хелперы для часто используемых методов
export const get = (url: string, params?: Record<string, string>) => {
  let endpoint = url;
  if (params) {
    const search = new URLSearchParams(params).toString();
    endpoint += `?${search}`;
  }
  return apiRequest(endpoint, { method: "GET" });
};

export const post = (url: string, body: any) => {
  return apiRequest(url, {
    method: "POST",
    body: JSON.stringify(body),
  });
};

export const postFormData = (url: string, body: FormData) => {
  return apiRequest(url, {
    method: "POST",
    body,
  });
};

export const patch = (url: string, body: any) => {
  return apiRequest(url, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
};

export const del = (url: string) => {
  return apiRequest(url, {
    method: "DELETE",
  });
};

// ============================================================================
// ANALYTICS DATA TRANSFORMERS
// Backend returns camelCase, frontend expects snake_case
// ============================================================================

/**
 * Transform backend usage response to frontend format
 * Backend: { utilizationPercentage } → Frontend: { utilization_percent }
 */
const transformAnalyticsUsage = (data: any): AnalyticsUsage => {
  if (!data || typeof data !== 'object') {
    return {
      trucks: { current: 0, limit: -1, utilization_percent: null },
      drivers: { current: 0, limit: -1, utilization_percent: null },
      sites: { current: 0, limit: -1, utilization_percent: null },
    };
  }

  const transformResource = (resource: any) => ({
    current: typeof resource?.current === 'number' ? resource.current : 0,
    limit: typeof resource?.limit === 'number' ? resource.limit : -1,
    utilization_percent: typeof resource?.utilizationPercentage === 'number'
      ? resource.utilizationPercentage
      : (typeof resource?.utilization_percent === 'number' ? resource.utilization_percent : null),
  });

  return {
    trucks: transformResource(data.trucks),
    drivers: transformResource(data.drivers),
    sites: transformResource(data.sites),
  };
};

/**
 * Transform backend trends response to frontend format
 * Backend: { shiftsCount, totalHours, totalSalary } → Frontend: { shifts_count, hours_worked, salary_paid }
 */
const transformAnalyticsTrends = (data: any[]): AnalyticsTrend[] => {
  if (!Array.isArray(data)) return [];

  return data.map((item: any) => ({
    date: item.date || null,
    shifts_count: typeof item.shiftsCount === 'number' ? item.shiftsCount :
                 (typeof item.shifts_count === 'number' ? item.shifts_count : 0),
    hours_worked: typeof item.totalHours === 'number' ? item.totalHours :
                  (typeof item.hours_worked === 'number' ? item.hours_worked : 0),
    salary_paid: typeof item.totalSalary === 'number' ? item.totalSalary :
                 (typeof item.salary_paid === 'number' ? item.salary_paid : 0),
  }));
};

/**
 * Transform backend drivers response to frontend format
 * Backend: { driverId, driverName, totalHours, totalSalary, shiftsCount }
 * → Frontend: { driver_id, driver_name, hours_worked, salary_paid, shifts_count }
 */
const transformAnalyticsDrivers = (data: any[]): AnalyticsDriver[] => {
  if (!Array.isArray(data)) return [];

  return data.map((item: any) => ({
    driver_id: typeof item.driverId === 'number' ? item.driverId :
                (typeof item.driver_id === 'number' ? item.driver_id : 0),
    driver_name: item.driverName || item.driver_name || 'Неизвестно',
    hours_worked: typeof item.totalHours === 'number' ? item.totalHours :
                  (typeof item.hours_worked === 'number' ? item.hours_worked : 0),
    salary_paid: typeof item.totalSalary === 'number' ? item.totalSalary :
                 (typeof item.salary_paid === 'number' ? item.salary_paid : 0),
    shifts_count: typeof item.shiftsCount === 'number' ? item.shiftsCount :
                  (typeof item.shifts_count === 'number' ? item.shifts_count : 0),
  }));
};

/**
 * Transform backend insights response to frontend format
 * Backend structure: { period, utilization, activityMetrics, insights }
 * Frontend structure: { underutilizedResources, nearLimitResources, costPerShift, recommendedActions, activityMetrics }
 */
const transformAnalyticsInsights = (data: any): AnalyticsInsights | null => {
  if (!data || typeof data !== 'object') {
    return null;
  }

  // Handle both old and new response formats
  const insights = data.insights || data;
  const activityMetrics = data.activityMetrics;

  return {
    underutilizedResources: {
      trucks: insights.underutilizedResources?.trucks || insights.underutilizedResources || [],
      sites: insights.underutilizedResources?.sites || [],
    },
    nearLimitResources: {
      trucks: insights.nearLimitResources?.trucks || null,
      drivers: insights.nearLimitResources?.drivers || null,
      sites: insights.nearLimitResources?.sites || null,
    },
    costPerShift: typeof insights.costPerShift === 'number' ? insights.costPerShift :
                  (typeof insights.cost_per_shift === 'number' ? insights.cost_per_shift : 0),
    recommendedActions: insights.recommendedActions || [],
    // v1.1.1: Include activityMetrics if available (for costPerShift display logic)
    ...(activityMetrics && {
      activityMetrics: {
        avgDailyActiveShifts: activityMetrics.avgDailyActiveShifts || 0,
        peakSimultaneousUsage: activityMetrics.peakSimultaneousUsage || 0,
        finishedShifts: activityMetrics.finishedShifts || 0,
      }
    })
  };
};

// ============================================================================
// ANALYTICS API FUNCTIONS (with transformers)
// ============================================================================

export const getAnalyticsUsage = async (): Promise<AnalyticsUsage> => {
  const data = await get(API_ENDPOINTS.ANALYTICS_USAGE);
  return transformAnalyticsUsage(data);
};

export const getAnalyticsTrends = async (days: number = 30): Promise<AnalyticsTrend[]> => {
  const data = await get(`${API_ENDPOINTS.ANALYTICS_TRENDS}?days=${days}`);
  return transformAnalyticsTrends(data);
};

export const getAnalyticsDrivers = async (days: number = 30, limit: number = 10): Promise<AnalyticsDriver[]> => {
  const data = await get(`${API_ENDPOINTS.ANALYTICS_DRIVERS}?days=${days}&limit=${limit}`);
  return transformAnalyticsDrivers(data);
};

export const getAnalyticsInsights = async (days: number = 30): Promise<AnalyticsInsights | null> => {
  const data = await get(`${API_ENDPOINTS.ANALYTICS_INSIGHTS}?days=${days}`);
  return transformAnalyticsInsights(data);
};

const fetchPrivateImageBlob = async (endpoint: string): Promise<Blob> => {
  const token = getAuthToken();
  const headers = new Headers();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "AbortError") {
        throw createApiError(
          "Превышено время ожидания запроса",
          ApiErrorType.TIMEOUT
        );
      }

      if (error.message.includes("Failed to fetch")) {
        throw createApiError(
          "Ошибка сети. Проверьте подключение к интернету",
          ApiErrorType.NETWORK
        );
      }
    }

    throw createApiError("Не удалось открыть файл", ApiErrorType.UNKNOWN);
  }

  if (response.status === 401) {
    const errorData = await parseBackendErrorPayload(response);
    const errorCode = errorData.code as BackendErrorCode | undefined;

    if (
      errorCode === BackendErrorCode.TOKEN_EXPIRED ||
      errorCode === BackendErrorCode.INVALID_TOKEN ||
      errorCode === BackendErrorCode.MISSING_TOKEN
    ) {
      clearAuth();
      window.location.reload();
      throw createApiError(
        "Сессия истекла. Войдите снова",
        ApiErrorType.AUTHENTICATION,
        401,
        errorCode
      );
    }

    throw createApiError(
      "Необходимо войти в систему",
      ApiErrorType.AUTHENTICATION,
      401,
      errorCode
    );
  }

  if (response.status === 403) {
    const errorData = await parseBackendErrorPayload(response);
    throw createApiError(
      extractBackendErrorMessage(
        errorData,
        "Недостаточно прав для просмотра файла"
      ),
      ApiErrorType.AUTHENTICATION,
      403,
      errorData.code as BackendErrorCode | undefined
    );
  }

  if (response.status === 404) {
    throw createApiError(
      "Файл не найден или больше недоступен",
      ApiErrorType.SERVER,
      404
    );
  }

  if (response.status === 409) {
    const errorData = await parseBackendErrorPayload(response);
    const code = String(errorData.code || errorData.error || "").toLowerCase();

    if (code === "external_media_reference") {
      throw createApiError(
        "Этот файл хранится во внешнем источнике и пока недоступен через защищённый просмотр",
        ApiErrorType.SERVER,
        409
      );
    }

    throw createApiError(
      extractBackendErrorMessage(
        errorData,
        "Файл временно недоступен для защищённого просмотра"
      ),
      ApiErrorType.SERVER,
      409
    );
  }

  if (response.status === 415) {
    throw createApiError(
      "Формат файла не поддерживается",
      ApiErrorType.SERVER,
      415
    );
  }

  if (!response.ok) {
    const errorData = await parseBackendErrorPayload(response);
    throw createApiError(
      extractBackendErrorMessage(errorData, `HTTP Error ${response.status}`),
      ApiErrorType.SERVER,
      response.status
    );
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("image/")) {
    throw createApiError(
      "Получен неподдерживаемый ответ сервера",
      ApiErrorType.SERVER,
      response.status
    );
  }

  return response.blob();
};

export const fetchShiftFileBlob = (shiftId: number | string, type: ShiftFileType) =>
  fetchPrivateImageBlob(API_ENDPOINTS.SHIFT_FILE(shiftId, type));

export const fetchWorkPhotoBlob = (shiftId: number, photoId: number) =>
  fetchPrivateImageBlob(`${API_ENDPOINTS.WORK_PHOTO(shiftId, photoId)}/file`);

export const openShiftFilePreview = async (
  shiftId: number | string,
  type: ShiftFileType
): Promise<void> => {
  const previewWindow = window.open("", "_blank");

  if (!previewWindow) {
    throw new Error(
      "Браузер заблокировал окно просмотра. Разрешите всплывающие окна для приложения."
    );
  }

  try {
    previewWindow.opener = null;
  } catch {
    // noop
  }

  try {
    previewWindow.document.title = "Загрузка...";
    previewWindow.document.body.innerHTML =
      "<p style=\"font-family: sans-serif; margin: 16px;\">Загрузка...</p>";

    const blob = await fetchShiftFileBlob(shiftId, type);
    const objectUrl = URL.createObjectURL(blob);

    previewWindow.location.replace(objectUrl);
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 60000);
  } catch (error) {
    previewWindow.close();
    throw error instanceof Error ? error : new Error("Не удалось открыть файл");
  }
};

// ============================================================================
// AUTH & SECURITY API
// ============================================================================

export const changePassword = async (
  currentPassword: string,
  newPassword: string
): Promise<{ message?: string; token?: string; user?: User }> => {
  const response = await post(API_ENDPOINTS.AUTH_PASSWORD, {
    currentPassword,
    newPassword,
  });

  if (response?.token) {
    applyReplacementAuthSession(response.token, response.user ?? null);
  }

  return response;
};

export const requestPasswordReset = async (email: string): Promise<{ message: string }> => {
  const response = await fetch(API_ENDPOINTS.AUTH_RESET_PASSWORD_REQUEST, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: normalizeLoginEmail(email) }),
  });

  if (!response.ok) {
    let errorMessage = "Не удалось отправить запрос на восстановление";
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorData.error || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return response.json();
};

export const confirmPasswordReset = async (
  token: string,
  newPassword: string
): Promise<{ message: string }> => {
  const response = await fetch(API_ENDPOINTS.AUTH_RESET_PASSWORD_CONFIRM, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, newPassword }),
  });

  if (!response.ok) {
    let errorMessage = "Не удалось обновить пароль";
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorData.error || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return response.json();
};

export const getSubscription = async (): Promise<SubscriptionInfo> => {
  const data = await get(API_ENDPOINTS.TENANT_SUBSCRIPTION);

  // Transform backend response if needed
  return {
    status: data.status || 'active',
    expires_at: data.expires_at || data.expiryDate || null,
    plan_name: data.plan_name || data.planName || undefined,
  };
};

export const getTenantBilling = async (): Promise<TenantBillingSummary> => {
  const data = await get(API_ENDPOINTS.TENANT_BILLING);
  const currentPlan = data.current_plan || data.currentPlan || null;
  const lastPayment = data.last_payment || data.lastPayment || null;
  const normalizePlan = (plan: any) => plan
    ? {
        ...(plan.id !== undefined ? { id: Number(plan.id) } : {}),
        code: String(plan.code || ""),
        name: String(plan.name || ""),
        limit_machines: Number(plan.limit_machines ?? plan.limitMachines ?? 0),
        limit_drivers: Number(plan.limit_drivers ?? plan.limitDrivers ?? 0),
        limit_sites: Number(plan.limit_sites ?? plan.limitSites ?? 0),
      }
    : null;
  const entitlement = data.entitlement || null;
  const normalizeUsage = (usage: any) => usage && typeof usage === "object"
    ? {
        drivers: {
          current: Number(usage.drivers?.current ?? 0),
          limit: Number(usage.drivers?.limit ?? 0),
          over_limit: Boolean(usage.drivers?.over_limit ?? usage.drivers?.overLimit),
        },
        trucks: {
          current: Number(usage.trucks?.current ?? 0),
          limit: Number(usage.trucks?.limit ?? 0),
          over_limit: Boolean(usage.trucks?.over_limit ?? usage.trucks?.overLimit),
        },
        sites: {
          current: Number(usage.sites?.current ?? 0),
          limit: Number(usage.sites?.limit ?? 0),
          over_limit: Boolean(usage.sites?.over_limit ?? usage.sites?.overLimit),
        },
      }
    : null;

  return {
    commercial_version: data.commercial_version,
    server_time: data.server_time,
    trial: data.trial,
    restricted: data.restricted,
    shift_access: data.shift_access,
    offers: data.offers,
    overages: data.overages,
    can_checkout: typeof data.can_checkout === "boolean" ? data.can_checkout : undefined,
    checkout_denial: data.checkout_denial,
    current_plan: currentPlan
      ? {
          code: currentPlan.code,
          name: currentPlan.name,
          price_monthly: Number(currentPlan.price_monthly ?? currentPlan.priceMonthly ?? 0),
          limit_machines: Number(currentPlan.limit_machines ?? currentPlan.limitMachines ?? 0),
          limit_drivers: Number(currentPlan.limit_drivers ?? currentPlan.limitDrivers ?? 0),
          limit_sites: Number(currentPlan.limit_sites ?? currentPlan.limitSites ?? 0),
        }
      : null,
    subscription_expires_at:
      data.subscription_expires_at || data.subscriptionExpiresAt || null,
    report_exports: {
      excel: typeof data.report_exports?.excel === "boolean" ? data.report_exports.excel : undefined,
      photos_zip: typeof data.report_exports?.photos_zip === "boolean" ? data.report_exports.photos_zip : undefined,
    },
    stored_plan: normalizePlan(data.stored_plan || data.storedPlan),
    effective_plan: normalizePlan(data.effective_plan || data.effectivePlan),
    entitlement: entitlement
      ? {
          source: entitlement.source,
          status: String(entitlement.status || "unknown"),
          starts_at: entitlement.starts_at || entitlement.startsAt || null,
          expires_at: entitlement.expires_at || entitlement.expiresAt || null,
        }
      : null,
    usage: normalizeUsage(data.usage),
    checkout_plans: data.checkout_plans && typeof data.checkout_plans === "object"
      ? Object.fromEntries(Object.entries(data.checkout_plans).flatMap(([code, value]) => {
          const policy = value as any;
          return typeof policy?.allowed === "boolean" && ["renew", "activate", "blocked"].includes(policy.action)
            ? [[code, {
                allowed: policy.allowed, action: policy.action,
                denial_code: typeof policy.denial_code === "string" ? policy.denial_code : null,
                available_after: typeof policy.available_after === "string" ? policy.available_after : null,
              }]] : [];
        }))
      : null,
    last_payment: lastPayment
      ? {
          id: Number(lastPayment.id),
          plan_code: lastPayment.plan_code || lastPayment.planCode || undefined,
          plan_name: lastPayment.plan_name || lastPayment.planName || undefined,
          status: String(lastPayment.status || "unknown"),
          amount: Number(lastPayment.amount ?? 0),
          currency: String(lastPayment.currency || "RUB"),
          period_months:
            lastPayment.period_months !== undefined ||
            lastPayment.periodMonths !== undefined
              ? Number(lastPayment.period_months ?? lastPayment.periodMonths)
              : undefined,
          paid_at: lastPayment.paid_at || lastPayment.paidAt || null,
          created_at: lastPayment.created_at || lastPayment.createdAt || null,
        }
      : null,
  };
};

export const getBillingPayments = async (): Promise<BillingPaymentSummary[]> => {
  const data = await get(API_ENDPOINTS.BILLING_PAYMENTS);
  if (!Array.isArray(data)) return [];

  return data.map((payment: any) => ({
    id: Number(payment.id),
    plan_code: payment.plan_code || payment.planCode || undefined,
    plan_name: payment.plan_name || payment.planName || undefined,
    status: String(payment.status || "unknown"),
    amount: Number(payment.amount ?? 0),
    currency: String(payment.currency || "RUB"),
    period_months:
      payment.period_months !== undefined || payment.periodMonths !== undefined
        ? Number(payment.period_months ?? payment.periodMonths)
        : undefined,
    paid_at: payment.paid_at || payment.paidAt || null,
    created_at: payment.created_at || payment.createdAt || null,
  }));
};

const checkoutRequests = new Map<string, Promise<BillingCheckoutResponse>>();

const checkoutStorageKey = (user: User, code: string) =>
  `logishift_checkout_intent_v1:${user.tenant_id}:${user.id}:${code}`;

export const hasBillingCheckoutIntent = (code: string): boolean => {
  const user = getUserInfo();
  try {
    return Boolean(user && sessionStorage.getItem(checkoutStorageKey(user, code)));
  } catch {
    return false;
  }
};

export const createBillingCheckout = (
  planCode: string,
  confirmation?: { planCode: string; amount: number; currency: "RUB" }
): Promise<BillingCheckoutResponse> => {
  const user = getUserInfo();
  if (!user?.id || !user.tenant_id) return Promise.reject(new Error("Для оплаты требуется повторный вход."));
  const storageKey = checkoutStorageKey(user, planCode);
  const active = checkoutRequests.get(storageKey);
  if (active) return active;
  let checkoutIntentId: string;
  try {
    checkoutIntentId = sessionStorage.getItem(storageKey) || crypto.randomUUID();
    sessionStorage.setItem(storageKey, checkoutIntentId);
  } catch { return Promise.reject(new Error("Не удалось сохранить попытку оплаты. Проверьте доступность хранилища браузера.")); }
  const request = (async () => {
    try {
      const data = await post(API_ENDPOINTS.BILLING_CHECKOUT, { planCode, checkoutIntentId, confirmation });
      const result = {
        payment_id: Number(data.payment_id ?? data.paymentId ?? 0),
        status: String(data.status || "pending"),
        confirmation_url: data.confirmation_url || data.confirmationUrl || null,
      };
      if (["succeeded", "canceled", "failed"].includes(result.status)) sessionStorage.removeItem(storageKey);
      return result;
    } catch (error) {
      if ((error as ApiError)?.backendCode === "CHECKOUT_CREATE_REJECTED") sessionStorage.removeItem(storageKey);
      throw error;
    } finally { checkoutRequests.delete(storageKey); }
  })();
  checkoutRequests.set(storageKey, request);
  return request;
};

export const getOwnerSummary = async (): Promise<OwnerSummary> => {
  return await get(API_ENDPOINTS.OWNER_SUMMARY);
};

export const getOwnerTenants = async (): Promise<OwnerTenantRow[]> => {
  const data = await get(API_ENDPOINTS.OWNER_TENANTS);
  return Array.isArray(data) ? data : [];
};

export const getOwnerTenantDetail = async (
  tenantId: number
): Promise<OwnerTenantDetail> => {
  return await get(API_ENDPOINTS.OWNER_TENANT_DETAIL(tenantId));
};

export type OwnerPilotPlanCode = "start" | "business" | "company";
export type OwnerPilotDurationDays = 14 | 30 | 60 | 90;
export type OwnerPilotSourceChannel =
  | "direct"
  | "community"
  | "product_radar"
  | "referral"
  | "other";

type OwnerPilotOperationResponse = {
  pilot: {
    status: "active" | "revoked";
    plan: { code: string; name: string };
    startsAt: string;
    expiresAt: string;
    sourceChannel: string;
    version: number;
  };
  operation: { id: string; action: "granted" | "extended" | "ended" };
};

const postOwnerPilotOperation = async (
  url: string,
  body: Record<string, unknown>,
  operationId: string
): Promise<OwnerPilotOperationResponse> => {
  return await apiRequest(url, {
    method: "POST",
    headers: { "Idempotency-Key": operationId },
    body: JSON.stringify(body),
  });
};

export const grantOwnerPilot = (
  tenantId: number,
  input: {
    planCode: OwnerPilotPlanCode;
    durationDays: OwnerPilotDurationDays;
    sourceChannel: OwnerPilotSourceChannel;
    reason: string;
  },
  operationId: string
) => postOwnerPilotOperation(API_ENDPOINTS.OWNER_PILOT_GRANT(tenantId), input, operationId);

export const extendOwnerPilot = (
  tenantId: number,
  input: { durationDays: OwnerPilotDurationDays; reason: string },
  operationId: string
) => postOwnerPilotOperation(API_ENDPOINTS.OWNER_PILOT_EXTEND(tenantId), input, operationId);

export const endOwnerPilot = (
  tenantId: number,
  input: { reason: string },
  operationId: string
) => postOwnerPilotOperation(API_ENDPOINTS.OWNER_PILOT_END(tenantId), input, operationId);

export const getOwnerSystem = async (): Promise<OwnerSystemSnapshot> => {
  return await get(API_ENDPOINTS.OWNER_SYSTEM);
};

export const getOwnerTraffic = (window: TrafficWindow): Promise<OwnerTrafficReport> =>
  get(`${API_BASE_URL}/owner/traffic?window=${encodeURIComponent(window)}`);

export const getOwnerInternalOverview = async (
  window: OwnerInternalOverviewWindow
): Promise<OwnerInternalOverview> => {
  return await get(`${API_ENDPOINTS.OWNER_INTERNAL_OVERVIEW}?window=${encodeURIComponent(window)}`);
};

export const recordDemoAttributionSuccess = async (
  attribution: Attribution
): Promise<void> => {
  await post(API_ENDPOINTS.ATTRIBUTION_DEMO_SUCCESS, {
    attribution, isInternal: readDemoFunnelSession()?.isInternal === true,
  });
};

export const recordDemoFunnelEvent = async (
  eventType: DemoFunnelEventType,
  demoSessionKey: string,
  attribution: Attribution,
  options: { keepalive?: boolean; isInternal?: boolean } = {}
): Promise<void> => {
  await apiRequest(API_ENDPOINTS.ATTRIBUTION_DEMO_FUNNEL, {
    method: "POST",
    body: JSON.stringify({ eventType, demoSessionKey, attribution, isInternal: options.isInternal === true }),
    keepalive: options.keepalive === true,
  });
};

// Pre-auth observation must not attach an account token or affect auth error handling.
export const recordPublicFunnelEvent = async (
  eventType: PublicFunnelEventType, demoSessionKey: string, attribution: Attribution, isInternal = false
): Promise<void> => {
  const response = await fetch(API_ENDPOINTS.ATTRIBUTION_PUBLIC_FUNNEL, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventType, demoSessionKey, attribution, isInternal: isInternal === true }),
    credentials: "omit", referrerPolicy: "no-referrer", keepalive: true,
  });
  if (!response.ok) throw new Error("Attribution unavailable");
};

/**
 * Get current shift for the logged-in user.
 * Returns null if no active shift exists (400/404), instead of throwing.
 * This prevents console errors for the expected "no shift" state.
 */
export const getCurrentShift = async (): Promise<any | null> => {
  try {
    return await get(API_ENDPOINTS.CURRENT_SHIFT);
  } catch (err) {
    // Silently return null for 400/404 (no active shift)
    // These are expected states, not errors
    const error = err as ApiError;
    if (error.status === 400 || error.status === 404) {
      return null;
    }
    // Re-throw other errors (network, auth, etc)
    throw err;
  }
};

/**
 * Accept an invite code to register as a driver.
 * POST /invites/accept
 */
export const acceptInvite = async (data: {
  code: string;
  full_name: string;
  email: string;
  password: string;
  consents: {
    accepted: true;
    versions: {
      offer: string;
      privacy_policy: string;
      personal_data: string;
    };
  };
}): Promise<void> => {
  await post(`${API_BASE_URL}/invites/accept`, data);
};

/**
 * Get Telegram link code for connecting the bot.
 * GET /auth/link-token
 */
export const getTelegramLinkCode = async (): Promise<{ code: string }> => {
  return await get(API_ENDPOINTS.TELEGRAM_LINK_CODE);
};

/**
 * Unlink Telegram account.
 * DELETE /users/telegram-link
 */
export const unlinkTelegram = async (): Promise<void> => {
  await del(API_ENDPOINTS.TELEGRAM_UNLINK);
};

/**
 * Refresh current user profile from API.
 * GET /users/me
 * Updates localStorage and returns the updated User object.
 * Falls back to cached user data if endpoint returns 404.
 */
export const refreshUser = async (): Promise<User> => {
  try {
    const data = await get(API_ENDPOINTS.USERS_ME);
    // Update localStorage with fresh user data
    setUserInfo(data);
    return data;
  } catch (err) {
    const error = err as ApiError;
    // If endpoint doesn't exist (404), return cached user data
    if (error.status === 404) {
      const cachedUser = getUserInfo();
      if (cachedUser) {
        return cachedUser;
      }
    }
    // Re-throw other errors
    throw err;
  }
};

const api = {
  loginUser,
  apiRequest,
  get,
  post,
  postFormData,
  patch,
  del,
  getUserInfo,
  setUserInfo,
  getAuthToken,
  setAuthToken,
  clearAuth,
  fetchShiftFileBlob,
  openShiftFilePreview,
  changePassword,
  requestPasswordReset,
  confirmPasswordReset,
  getSubscription,
  getTenantBilling,
  getBillingPayments,
  createBillingCheckout,
  getOwnerSummary,
  getOwnerSystem,
  getOwnerInternalOverview,
  recordDemoAttributionSuccess,
  getOwnerTenants,
  getOwnerTenantDetail,
  grantOwnerPilot,
  extendOwnerPilot,
  endOwnerPilot,
  getCurrentShift,
  acceptInvite,
  getTelegramLinkCode,
  unlinkTelegram,
  refreshUser,
  TOKEN_KEY,
  USER_KEY,
  // Export enums for convenience
  ApiErrorType,
  BackendErrorCode,
};

export default api;
