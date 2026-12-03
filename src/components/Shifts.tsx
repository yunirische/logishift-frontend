import { useActionDialog } from "./ActionDialog";
import React, { Suspense, useCallback, useEffect, useId, useState } from "react";
import { Filter, X, ChevronDown, Download, Lock, AlertTriangle } from "lucide-react";
import { DemoPhotoPreviewDialog } from "./DemoPhotoPreviewDialog";
import { WorkPhotoViolation } from "./WorkPhotoViolation";
import { isDemoTenantId } from "../config/demo";
import { API_ENDPOINTS } from "../constants";
import { useDemoSession } from "../context/DemoSessionContext";
import {
  DemoPhotoMetadata,
  DemoPhotoType,
  DemoScenarioShift,
} from "../lib/demoSession";
import api, { openShiftFilePreview, ShiftFileType } from "../services/api";
import { useTenantBillingSummary } from "../hooks/useTenantBillingSummary";
import { Shift, UserRole } from "../types";
import { formatForDisplay } from "../utils/dateUtils";
import { buildShiftQueryString } from "../utils/shiftFilters";
import { getShiftDuration } from "../utils/shiftDuration";

import DemoSamplePhoto from "./DemoSamplePhoto";
import type { DemoExampleId } from "../lib/demoExamples";

const PAGE_SIZE = 20;

const getDemoPhotoLabel = (type: DemoPhotoType): string => {
  switch (type) {
    case "start":
      return "Одометр до смены";
    case "end":
      return "Одометр после смены";
    case "invoice":
      return "Накладная";
  }
};

const EditShiftModal = React.lazy(() => import("./EditShiftModal"));

type DisplayShift = Omit<Shift, "id"> & {
  id: number | string;
  driver_id?: number | null;
  is_demo_synthetic?: boolean;
  workExample?: DemoExampleId;
  demo_photo_metadata?: Partial<Record<DemoPhotoType, DemoPhotoMetadata>>;
};

const projectDemoShiftForRegistry = (
  shift: DemoScenarioShift
): DisplayShift => ({
  id: shift.id,
  workExample: shift.workSampleAdded ? shift.exampleId : undefined,
  driver_id: shift.driverId,
  driver_name: shift.driverName,
  truck_id:
    typeof shift.truckId === "number" ? shift.truckId : undefined,
  truck_name: shift.truckName,
  site_id: typeof shift.siteId === "number" ? shift.siteId : undefined,
  site_name: shift.siteName,
  start_time: shift.startedAt,
  end_time: shift.finishedAt || undefined,
  created_at: shift.startedAt,
  status: shift.status,
  comment: shift.comment || undefined,
  photos: {
    start: Boolean(shift.photos.start),
    end: Boolean(shift.photos.end),
    invoice: Boolean(shift.photos.invoice),
  },
  requires_odo_start: shift.odometerRequired,
  requires_odo_end: shift.odometerRequired,
  requires_invoice: shift.invoiceRequired,
  demo_photo_metadata: shift.photos,
  is_demo_synthetic: true,
});

const PhotoLink = React.memo(
  ({
    shiftId,
    type,
    hasPhoto,
    icon,
    desktopLabel,
    title,
    isDemoMode = false,
    onError,
  }: {
    shiftId: number | string;
    type: ShiftFileType;
    hasPhoto: boolean;
    icon: string;
    desktopLabel?: string;
    title: string;
    isDemoMode?: boolean;
    onError: (message: string) => void;
  }) => {
    const [isOpening, setIsOpening] = useState(false);
    const isMountedRef = React.useRef(true);

    useEffect(() => {
      return () => {
        isMountedRef.current = false;
      };
    }, []);

    if (!hasPhoto) return null;

    const label = desktopLabel ? (
      <>
        <span className="xl:hidden">{icon}</span>
        <span className="hidden xl:inline">{desktopLabel}</span>
      </>
    ) : icon;

    if (isDemoMode) {
      return (
        <span
          className="inline-flex h-8 items-center rounded-full bg-amber-50 px-2 text-[10px] font-semibold text-amber-700"
          title={`${title}: фото недоступно в демо`}
        >
          {label} · демо
        </span>
      );
    }

    const handlePreview = async () => {
      if (isOpening) return;
      setIsOpening(true);

      try {
        await openShiftFilePreview(shiftId, type);
      } catch (error) {
        if (isMountedRef.current) {
          onError(
            error instanceof Error ? error.message : "Не удалось открыть файл"
          );
        }
      } finally {
        if (isMountedRef.current) {
          setIsOpening(false);
        }
      }
    };

    return (
      <button
        type="button"
        onClick={() => {
          void handlePreview();
        }}
        disabled={isOpening}
        aria-label={title}
        aria-busy={isOpening}
        className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-blue-700"
        title={title}
      >
        {label}
      </button>
    );
  }
);

PhotoLink.displayName = "PhotoLink";

type ShiftListResponse = {
  items: Shift[];
  total: number;
};

type ReportExportFeature = "excel" | "photos_zip";

interface ShiftsProps {
  initialSiteFilter?: { id: string; name: string };
  onNavigateToBilling?: () => void;
  focusDemoShiftId?: string | null;
  onFocusDemoShiftHandled?: () => void;
}

const normalizeShiftResponse = (response: any): ShiftListResponse => {
  if (response && typeof response === "object") {
    if (Array.isArray(response.data)) {
      return {
        items: response.data,
        total: response.total || response.count || response.data.length,
      };
    }

    if (Array.isArray(response)) {
      return {
        items: response,
        total: response.length,
      };
    }
  }

  if (Array.isArray(response)) {
    return {
      items: response,
      total: response.length,
    };
  }

  return { items: [], total: 0 };
};

const filenameFromDisposition = (
  contentDisposition: string | null,
  fallback: string
) => {
  const utfMatch = contentDisposition?.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch?.[1]) {
    return decodeURIComponent(utfMatch[1]);
  }
  const match = contentDisposition?.match(
    /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/
  );
  return match?.[1]?.replace(/['"]/g, "") || fallback;
};

const Shifts: React.FC<ShiftsProps> = ({
  initialSiteFilter,
  onNavigateToBilling,
  focusDemoShiftId = null,
  onFocusDemoShiftHandled,
}) => {
  const {
    activeShift: demoActiveShift,
    finishedShifts: demoFinishedShifts,
    getDemoPhotoPreview,
  } = useDemoSession();
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [timezone, setTimezone] = useState("Europe/Moscow");
  const [timezoneLoaded, setTimezoneLoaded] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [filters, setFilters] = useState({
    driver_id: "",
    truck_id: "",
    site_id: initialSiteFilter?.id ?? "",
    date_from: "",
    date_to: "",
    status: "",
    accounting: "included" as "included" | "excluded" | "all",
  });
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [trucks, setTrucks] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [exporting, setExporting] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [demoPreview, setDemoPreview] = useState<{
    url: string;
    fileName: string;
  } | null>(null);
  const [expandedDemoShiftId, setExpandedDemoShiftId] = useState<string | null>(
    null
  );
  const [highlightedDemoShiftId, setHighlightedDemoShiftId] = useState<
    string | null
  >(null);
  const [demoHighlightCycle, setDemoHighlightCycle] = useState(0);
  const focusedDemoRowRef = React.useRef<HTMLTableRowElement | null>(null);
  const columnId = useId();

  const user = api.getUserInfo();
  const isAdmin =
    user?.role === UserRole.ADMIN || user?.role === UserRole.FOREMAN;
  const isDemoMode = isDemoTenantId(user?.tenant_id);

  const { billing, isLoading: billingLoading, error: billingError, refreshBilling, setBilling } =
    useTenantBillingSummary({ autoLoad: isAdmin });
  const [exportNotice, setExportNotice] = useState<ReportExportFeature | null>(null);
  const exportAccess = (feature: ReportExportFeature): boolean | undefined =>
    billingLoading || billingError ? undefined : billing?.report_exports?.[feature];
  const excelAccess = exportAccess("excel");
  const zipAccess = exportAccess("photos_zip");
  const accessUnknown = excelAccess === undefined || zipAccess === undefined;

  useEffect(() => {
    if (!isAdmin) return;
    const refresh = () => { void refreshBilling(); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [isAdmin, refreshBilling]);

  useEffect(() => {
    if (exportNotice && (exportNotice === "excel" ? excelAccess : zipAccess) === true) {
      setExportNotice(null);
    }
  }, [exportNotice, excelAccess, zipAccess]);

  const { ask, dialog } = useActionDialog();

  const downloadReport = async (
    endpoint: string,
    fallbackFilename: string,
    feature: ReportExportFeature
  ) => {
    if (exportAccess(feature) !== true) {
      if (exportAccess(feature) === false) setExportNotice(feature);
      return;
    }
    const setBusy = feature === "excel" ? setExporting : setExportingZip;
    setBusy(true);
    try {
      const token = api.getAuthToken();
      const queryString = buildShiftQueryString({
        page: 1,
        limit: PAGE_SIZE,
        filters,
        tenantTimezone: timezone,
      });
      const response = await fetch(`${endpoint}?${queryString}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        const contentType = response.headers.get("Content-Type") || "";
        const err = contentType.includes("application/json")
          ? await response.json().catch(() => ({}))
          : {};
        if (response.status === 403 && err.code === "EXPORT_PLAN_REQUIRED") {
          setExportNotice(feature);
          setBilling(null);
          await refreshBilling();
          return;
        }
        void ask((err as any).error || `Ошибка экспорта (${response.status})`);
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;

      const contentDisposition = response.headers.get("Content-Disposition");
      link.download = filenameFromDisposition(contentDisposition, fallbackFilename);

      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(link);
    } catch (error: any) {
      void ask(error.message || "Не удалось скачать файл");
    } finally {
      setBusy(false);
    }
  };

  const handleExcelExport = () =>
    downloadReport(API_ENDPOINTS.REPORTS_EXCEL, "logishift-shifts-report.xlsx", "excel");

  const handleZipExport = () =>
    downloadReport(API_ENDPOINTS.REPORTS_PHOTOS_ZIP, "logishift-shift-photos.zip", "photos_zip");

  useEffect(() => {
    const fetchFilterData = async () => {
      if (!isAdmin) return;

      try {
        const [driversRes, trucksRes, sitesRes] = await Promise.all([
          api.get(API_ENDPOINTS.DRIVERS),
          api.get(API_ENDPOINTS.TRUCKS),
          api.get(API_ENDPOINTS.SITES),
        ]);

        setDrivers(Array.isArray(driversRes) ? driversRes : []);
        setTrucks(Array.isArray(trucksRes) ? trucksRes : []);
        setSites(Array.isArray(sitesRes) ? sitesRes : []);
      } catch (error) {
        console.error("Failed to load filter data:", error);
      }
    };

    void fetchFilterData();
  }, [isAdmin]);

  const buildQueryString = useCallback(
    (pageNumber: number) => {
      return buildShiftQueryString({
        page: pageNumber,
        limit: PAGE_SIZE,
        filters,
        tenantTimezone: timezone,
      });
    },
    [filters, timezone]
  );

  const updateShiftSnapshot = useCallback((items: Shift[], total: number) => {
    setShifts(items);
    setHasMore(items.length < total);
    setTotalCount(total);
    setEditingShift((current) => {
      if (!current) return current;
      return items.find((item) => item.id === current.id) || current;
    });
  }, []);

  const requestShiftPage = useCallback(
    async (pageNumber: number) => {
      const queryString = buildQueryString(pageNumber);
      const response = await api.get(`${API_ENDPOINTS.SHIFTS}?${queryString}`);
      return normalizeShiftResponse(response);
    },
    [buildQueryString]
  );

  const fetchShifts = useCallback(
    async ({
      pageNumber = page,
      append = false,
      showLoader = true,
      preserveVisiblePages = false,
    }: {
      pageNumber?: number;
      append?: boolean;
      showLoader?: boolean;
      preserveVisiblePages?: boolean;
    } = {}) => {
      try {
        if (append) {
          setLoadingMore(true);
        } else if (showLoader) {
          setLoading(true);
        }

        if (preserveVisiblePages && pageNumber > 1) {
          const pageRequests = Array.from(
            { length: pageNumber },
            (_, index) => requestShiftPage(index + 1)
          );
          const pages = await Promise.all(pageRequests);
          const mergedItems = pages.flatMap((pageData) => pageData.items);
          const total = pages[pages.length - 1]?.total || mergedItems.length;
          updateShiftSnapshot(mergedItems, total);
          return;
        }

        const { items, total } = await requestShiftPage(pageNumber);

        if (append) {
          setShifts((prev) => {
            const existingIds = new Set(prev.map((item) => item.id));
            const appendedItems = items.filter(
              (item) => !existingIds.has(item.id)
            );
            const updated = [...prev, ...appendedItems];
            setHasMore(updated.length < total);
            return updated;
          });
          setTotalCount(total);
        } else {
          updateShiftSnapshot(items, total);
        }
      } catch (error) {
        console.error("Shifts fetch error:", error);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [page, requestShiftPage, updateShiftSnapshot]
  );

  useEffect(() => {
    void fetchShifts({
      pageNumber: page,
      append: page > 1,
      showLoader: page === 1,
    });
  }, [fetchShifts, page]);

  const refreshVisibleShifts = useCallback(() => {
    if (!isAdmin || document.visibilityState !== "visible" || loadingMore) {
      return;
    }

    void fetchShifts({
      pageNumber: page,
      showLoader: false,
      preserveVisiblePages: true,
    });
  }, [fetchShifts, isAdmin, loadingMore, page]);

  useEffect(() => {
    if (!isAdmin) return;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        refreshVisibleShifts();
      }
    };

    const intervalId = window.setInterval(refreshVisibleShifts, 15000);

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [isAdmin, refreshVisibleShifts]);

  useEffect(() => {
    const fetchTimezone = async () => {
      try {
        const data = await api.get(API_ENDPOINTS.TENANT_SETTINGS);
        setTimezone(data.timezone || "Europe/Moscow");
      } catch (error) {
        console.error("Failed to fetch timezone:", error);
        setTimezone("Europe/Moscow");
      } finally {
        setTimezoneLoaded(true);
      }
    };

    void fetchTimezone();
  }, []);

  const serverDisplayShifts = isAdmin
    ? shifts
    : shifts.filter((shift) => shift.driver_name === user?.full_name);
  const syntheticShifts = isDemoMode
    ? [demoActiveShift, ...demoFinishedShifts]
        .filter((shift): shift is DemoScenarioShift => Boolean(shift))
        .filter((shift) => isAdmin || shift.driverId === user?.id)
        .filter((shift) => {
          if (filters.driver_id && String(shift.driverId) !== filters.driver_id) {
            return false;
          }
          if (filters.truck_id && String(shift.truckId) !== filters.truck_id) {
            return false;
          }
          if (filters.site_id && String(shift.siteId) !== filters.site_id) {
            return false;
          }
          if (filters.status && shift.status !== filters.status) return false;
          if (filters.accounting === "excluded") return false;

          const startedAt = Date.parse(shift.startedAt);
          if (
            filters.date_from &&
            startedAt < new Date(`${filters.date_from}T00:00:00`).getTime()
          ) {
            return false;
          }
          if (
            filters.date_to &&
            startedAt > new Date(`${filters.date_to}T23:59:59.999`).getTime()
          ) {
            return false;
          }
          return true;
        })
        .map(projectDemoShiftForRegistry)
    : [];
  const displayShifts: DisplayShift[] = [
    ...syntheticShifts,
    ...serverDisplayShifts,
  ];
  const displayTotalCount = totalCount + syntheticShifts.length;
  const focusedDemoShiftIsVisible = displayShifts.some(
    (shift) =>
      shift.is_demo_synthetic && String(shift.id) === focusDemoShiftId
  );

  useEffect(() => {
    if (
      !focusDemoShiftId ||
      loading ||
      !focusedDemoShiftIsVisible ||
      !focusedDemoRowRef.current
    ) {
      return;
    }

    focusedDemoRowRef.current.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    setHighlightedDemoShiftId(focusDemoShiftId);
    setDemoHighlightCycle((current) => current + 1);
    onFocusDemoShiftHandled?.();
  }, [
    focusDemoShiftId,
    focusedDemoShiftIsVisible,
    loading,
    onFocusDemoShiftHandled,
  ]);

  useEffect(() => {
    if (!highlightedDemoShiftId) {
      return;
    }

    const highlightedId = highlightedDemoShiftId;
    const timeoutId = window.setTimeout(() => {
      setHighlightedDemoShiftId((current) =>
        current === highlightedId ? null : current
      );
    }, 2400);

    return () => window.clearTimeout(timeoutId);
  }, [demoHighlightCycle, highlightedDemoShiftId]);

  const resetFilters = () => {
    setFilters({
      driver_id: "",
      truck_id: "",
      site_id: "",
      date_from: "",
      date_to: "",
      status: "",
      accounting: "included",
    });
    setPage(1);
    setShifts([]);
  };

  const showCancelled = filters.accounting === "all";

  const getStatusStyle = (status: any) => {
    const normalizedStatus = (status || "").toLowerCase();

    switch (normalizedStatus) {
      case "active":
        return "bg-indigo-50 text-[#0a192f] border-indigo-100";
      case "pending_invoice":
      case "awaiting_invoice":
        return "bg-amber-50 text-amber-600 border-amber-100";
      case "finished":
      case "completed":
        return "bg-emerald-50 text-emerald-600 border-emerald-100";
      case "cancelled":
        return "bg-rose-50 text-rose-700 border-rose-100";
      default:
        return "bg-slate-50 text-slate-600 border-slate-100";
    }
  };

  const getStatusLabel = (status: any) => {
    const normalizedStatus = (status || "").toLowerCase();
    const labels: Record<string, string> = {
      active: "АКТИВНА",
      finished: "ЗАВЕРШЕНА",
      completed: "ЗАВЕРШЕНА",
      cancelled: "ОТМЕНЕНА",
      awaiting_odo_start: "ОЖИДАЕТ СТАРТ",
      awaiting_odo_end: "ОЖИДАЕТ ФИНИШ",
      awaiting_invoice: "ОЖИДАЕТ НАКЛАДНУЮ",
      pending_site: "ОЖИДАЕТ ОБЪЕКТ",
      pending_truck: "ОЖИДАЕТ МАШИНУ",
    };
    return labels[normalizedStatus] || String(status || "-").toUpperCase();
  };

  const isValidDate = (dateString: string | null | undefined): boolean => {
    if (!dateString) return false;
    const date = new Date(dateString);
    return date instanceof Date && !Number.isNaN(date.getTime());
  };

  const formatShiftTime = (shift: DisplayShift) => {
    const status = (shift.status || "").toLowerCase();

    if (status === "finished" || status === "completed") {
      if (isValidDate(shift.start_time) && isValidDate(shift.end_time)) {
        const startDate = formatForDisplay(
          shift.start_time!,
          timezone,
          "DD.MM.YYYY"
        );
        const startTime = formatForDisplay(shift.start_time!, timezone, "HH:mm");
        const endDate = formatForDisplay(shift.end_time!, timezone, "DD.MM.YYYY");
        const endTime = formatForDisplay(shift.end_time!, timezone, "HH:mm");

        if (startDate === endDate) {
          return `${startDate} ${startTime} - ${endTime}`;
        }

        return `${startDate} ${startTime} - ${endDate} ${endTime}`;
      }
    }

    if (status === "active" && isValidDate(shift.start_time)) {
      const startDate = formatForDisplay(
        shift.start_time!,
        timezone,
        "DD.MM.YYYY"
      );
      const startTime = formatForDisplay(shift.start_time!, timezone, "HH:mm");
      return `${startDate} ${startTime} -`;
    }

    if (isValidDate(shift.created_at)) {
      const date = new Date(shift.created_at!);
      const day = String(date.getDate()).padStart(2, "0");
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const year = date.getFullYear();
      const hours = String(date.getHours()).padStart(2, "0");
      const minutes = String(date.getMinutes()).padStart(2, "0");
      return `${day}.${month}.${year} ${hours}:${minutes}`;
    }

    return "-";
  };

  const formatMileage = (mileage: number | null | undefined): string => {
    if (mileage === null || mileage === undefined || mileage === 0) {
      return "-";
    }

    return mileage.toLocaleString("ru-RU") + " км";
  };

  const loadMore = () => {
    setPage((prev) => prev + 1);
  };

  if (loading) {
    return (
      <div className="animate-pulse p-20 text-center text-[10px] font-semibold uppercase tracking-widest text-[#0a192f]">
        Загрузка истории...
      </div>
    );
  }

  const activeFilterCount = [
    filters.driver_id,
    filters.truck_id,
    filters.site_id,
    filters.date_from,
    filters.date_to,
    filters.status,
    filters.accounting !== "included" ? filters.accounting : "",
  ].filter(Boolean).length;
  const hasActiveFilters = activeFilterCount > 0;
  const selectedSite = sites.find((site) => String(site.id) === filters.site_id);
  const selectedSiteName = selectedSite?.name ||
    (initialSiteFilter?.id === filters.site_id ? initialSiteFilter?.name : undefined) ||
    filters.site_id;

  const updateFilters = (next: Partial<typeof filters>) => {
    setFilters((prev) => ({ ...prev, ...next }));
    setPage(1);
    setShifts([]);
  };

  const durationNow = Date.now();

  return (
    <div className="space-y-4">
      {dialog}
      {previewError && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{previewError}</span>
          <button
            type="button"
            onClick={() => setPreviewError(null)}
            className="shrink-0 text-red-500 transition-colors hover:text-red-700"
            aria-label="Закрыть сообщение об ошибке"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {isAdmin && (
        <div className="rounded-lg border border-slate-50 bg-white p-4 shadow-sm">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center gap-2 text-sm font-semibold text-slate-700 transition-colors hover:text-[#0a192f]"
          >
            <Filter size={16} />
            Фильтры
            {hasActiveFilters && (
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-[#0a192f]">
                {activeFilterCount}
              </span>
            )}
            <ChevronDown
              size={16}
              className={`transition-transform ${
                showFilters ? "rotate-180" : ""
              }`}
            />
          </button>

          {filters.site_id && (
            <div className="mt-3 flex max-w-full items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 text-xs font-medium text-slate-700">
              <span className="min-w-0 flex-1 break-words py-2">Объект: <strong>{selectedSiteName}</strong></span>
              <button type="button" onClick={() => updateFilters({ site_id: "" })}
                aria-label="Сбросить фильтр по объекту"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-sky-100 focus-visible:ring-2 focus-visible:ring-blue-700">
                <X size={16} aria-hidden="true"/>
              </button>
            </div>
          )}

          {showFilters && (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-500">
                  Водитель
                </label>
                <select
                  value={filters.driver_id}
                  onChange={(event) => {
                    updateFilters({ driver_id: event.target.value });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">Все водители</option>
                  {drivers.map((driver) => (
                    <option key={driver.id} value={driver.id}>
                      {driver.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-500">
                  Машина
                </label>
                <select
                  value={filters.truck_id}
                  onChange={(event) => {
                    updateFilters({ truck_id: event.target.value });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">Все машины</option>
                  {trucks.map((truck) => (
                    <option key={truck.id} value={truck.id}>
                      {truck.name} ({truck.plate})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="registry-site-filter" className="mb-2 block text-xs font-semibold uppercase text-slate-500">
                  Объект
                </label>
                <select
                  id="registry-site-filter"
                  value={filters.site_id}
                  onChange={(event) => updateFilters({ site_id: event.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">Все объекты</option>
                  {filters.site_id && !selectedSite && <option value={filters.site_id}>{selectedSiteName}</option>}
                  {sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-500">
                  Период с
                </label>
                <input
                  type="date"
                  value={filters.date_from}
                  onChange={(event) => updateFilters({ date_from: event.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-500">
                  Период по
                </label>
                <input
                  type="date"
                  value={filters.date_to}
                  onChange={(event) => updateFilters({ date_to: event.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-500">
                  Статус
                </label>
                <select
                  value={filters.status}
                  onChange={(event) => updateFilters({ status: event.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">Все статусы</option>
                  <option value="active">Активна</option>
                  <option value="finished">Завершена</option>
                  <option value="cancelled">Отменена</option>
                  <option value="awaiting_odo_start">Ожидает старт</option>
                  <option value="awaiting_odo_end">Ожидает финиш</option>
                  <option value="awaiting_invoice">Ожидает накладную</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-500">
                  Учёт
                </label>
                <select
                  value={filters.accounting}
                  onChange={(event) =>
                    updateFilters({
                      accounting: event.target.value as "included" | "excluded" | "all",
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="included">Учитываемые</option>
                  <option value="excluded">Не учитываемые</option>
                  <option value="all">Все</option>
                </select>
              </div>

              {hasActiveFilters && (
                <div className="flex justify-end sm:col-span-2 xl:col-span-4">
                  <button
                    onClick={resetFilters}
                    className="flex items-center gap-2 px-4 py-2 text-sm text-slate-600 transition-colors hover:text-red-600"
                  >
                    <X size={16} />
                    Сбросить фильтры
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-slate-50 bg-white shadow-sm">
        <div className="flex flex-col items-start justify-between gap-3 border-b border-slate-50 px-6 py-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-xl font-semibold text-[#1B254B]">
              {isAdmin ? "Реестр смен" : "Мои записи"}
            </h2>
            <p className="mt-0.5 text-[10px] font-medium text-slate-400">
              {isAdmin
                ? "Все смены компании: активные, завершённые и созданные администратором."
                : displayTotalCount > 0
                  ? `Показано: ${displayShifts.length} из ${displayTotalCount}`
                  : "История и текущий статус смен водителей."}
            </p>
          </div>

          {isAdmin && (
            <div className="flex flex-col gap-2 sm:items-end">
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() =>
                    updateFilters({
                      accounting: showCancelled ? "included" : "all",
                    })
                  }
                  className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                    showCancelled
                      ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {showCancelled ? "Скрыть отмененные" : "Показать отмененные"}
                </button>
                <button
                  onClick={handleExcelExport}
                  disabled={exporting || exportingZip || excelAccess === undefined}
                  className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {excelAccess === false ? <Lock size={15} aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
                  <span>{exporting ? "Загрузка..." : "Выгрузить в Excel"}{excelAccess === false && <span className="block text-xs font-medium">Доступно со Старт</span>}</span>
                </button>
                <button
                  onClick={handleZipExport}
                  disabled={exportingZip || exporting || zipAccess === undefined}
                  className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-700 transition-colors hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {zipAccess === false ? <Lock size={15} aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
                  <span>{exportingZip ? "Загрузка..." : "Выгрузить фото ZIP"}{zipAccess === false && <span className="block text-xs font-medium">Доступно со Старт</span>}</span>
                </button>
              </div>
              {accessUnknown && (
                <div className="text-sm text-slate-600" role="status">
                  {billingLoading ? "Проверяем доступ к экспорту…" : "Доступ к экспорту не подтверждён. Обновите данные по тарифу."}
                  {!billingLoading && <button type="button" className="ml-2 font-semibold text-blue-700 underline" onClick={() => { void refreshBilling(); }}>Обновить доступ</button>}
                </div>
              )}
              {exportNotice && (
                <div className="max-w-lg rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700" role="status">
                  <p>{exportNotice === "excel" ? "Экспорт Excel доступен с тарифа Старт." : "Выгрузка фото ZIP доступна с тарифа Старт."}</p>
                  {user?.role === UserRole.FOREMAN && <p className="mt-1">Тариф подключает администратор компании.</p>}
                  {onNavigateToBilling && <button type="button" className="mt-2 font-semibold text-blue-700 underline" onClick={onNavigateToBilling}>Посмотреть тарифы</button>}
                </div>
              )}
              {isDemoMode && (
                <p className="text-xs leading-5 text-amber-700">
                  Демо показывает возможности тарифов Старт и выше. Созданная в демо смена хранится только в браузере и не входит в экспорт.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table role="table" className="block w-full border-collapse text-left xl:table">
            <thead role="rowgroup" className="sr-only xl:not-sr-only xl:table-header-group">
              <tr role="row" className="bg-slate-50/50 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                <th id={columnId + "-id"} scope="col" role="columnheader" className="px-4 py-2">ID смены</th>
                <th id={columnId + "-driver"} scope="col" role="columnheader" className="px-4 py-2">
                  {isAdmin ? "Водитель" : "Машина"}
                </th>
                <th id={columnId + "-site"} scope="col" role="columnheader" className="px-3 py-2">Объект</th>
                <th id={columnId + "-time"} scope="col" role="columnheader" className="px-3 py-2">Время</th>
                <th id={columnId + "-duration"} scope="col" role="columnheader" className="px-3 py-2">Длительность</th>
                <th id={columnId + "-mileage"} scope="col" role="columnheader" className="px-3 py-2">Пробег</th>
                <th id={columnId + "-status"} scope="col" role="columnheader" className="px-4 py-2">Статус</th>
                <th id={columnId + "-details"} scope="col" role="columnheader" className="px-4 py-2 text-right">Детали</th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="block divide-y divide-slate-200 text-xs xl:table-row-group xl:divide-slate-50">
              {displayShifts.length > 0 ? (
                displayShifts.map((shift) => {
                  const duration = getShiftDuration(shift, durationNow);
                  return (
                  <React.Fragment key={shift.id}>
                  <tr
                    ref={
                      shift.is_demo_synthetic &&
                      String(shift.id) === focusDemoShiftId
                        ? focusedDemoRowRef
                        : undefined
                    }
                    data-testid={
                      shift.is_demo_synthetic
                        ? `demo-registry-row-${shift.id}`
                        : undefined
                    }
                    role="row"
                    className={`grid grid-cols-2 items-start gap-x-3 gap-y-2 px-3 py-3 transition-colors hover:bg-indigo-50/10 xl:table-row xl:p-0 ${
                      shift.is_excluded ? "bg-slate-50/60 text-slate-500 opacity-75" : ""
                    } ${
                      highlightedDemoShiftId === String(shift.id)
                        ? "bg-amber-100 ring-2 ring-inset ring-amber-400"
                        : ""
                    }`}
                  >
                    <td role="cell" headers={columnId + "-id"} className="order-1 min-w-0 xl:px-3 xl:py-2">
                      <span className="break-all font-mono text-xs font-semibold text-slate-600">
                        #{shift.id}
                      </span>
                      {shift.is_demo_synthetic && (
                        <span className="mt-1 block text-[9px] font-semibold uppercase text-amber-700">
                          Демонстрационная смена
                        </span>
                      )}
                    </td>
                    <td role="cell" headers={columnId + "-driver"} className="order-3 col-span-2 min-w-0 xl:px-3 xl:py-2">
                      <p className="break-words text-sm font-semibold text-[#1B254B] xl:text-xs">
                        {isAdmin ? shift.driver_name : shift.truck_name}
                      </p>
                      {isAdmin && (
                        <p className="text-[10px] font-semibold text-slate-400">
                          {shift.truck_name}
                        </p>
                      )}
                      {shift.is_excluded && (
                        <span
                          title={shift.exclusion_reason || undefined}
                          className="mt-1 inline-flex rounded-full border border-rose-100 bg-rose-50 px-2 py-0.5 text-[9px] font-bold uppercase text-rose-700"
                        >
                          НЕ УЧИТЫВАТЬ
                        </span>
                      )}
                      {shift.exclusion_reason && (
                        <p className="mt-1 max-w-[18rem] text-[10px] leading-relaxed text-rose-700">
                          Причина: {shift.exclusion_reason}
                        </p>
                      )}
                      {shift.status === "finished" && shift.work_photo_violation_reason && (
                        <div className="max-w-[18rem]">
                          <WorkPhotoViolation reason={shift.work_photo_violation_reason} />
                        </div>
                      )}
                    </td>
                    <td role="cell" headers={columnId + "-site"} className="order-4 col-span-2 min-w-0 break-words text-xs font-medium text-slate-700 xl:px-3 xl:py-2">
                      <span className="mr-1 text-slate-500 xl:hidden">Объект:</span>
                      {(shift as any).site?.name || shift.site_name || "-"}
                    </td>
                    <td role="cell" headers={columnId + "-time"} className="order-5 col-span-2 min-w-0 text-xs tabular-nums text-slate-700 xl:px-3 xl:py-2 xl:text-[11px]">
                      <span className="mr-1 text-slate-500 xl:hidden">Время:</span>
                      {formatShiftTime(shift)}
                    </td>
                    <td role="cell" headers={columnId + "-duration"} className="order-6 min-w-0 text-xs font-semibold tabular-nums text-slate-800 xl:px-3 xl:py-2">
                      <span className="block font-normal text-slate-500 xl:hidden">Длительность</span>
                      {duration.label}
                    </td>
                    <td role="cell" headers={columnId + "-mileage"} className="order-7 min-w-0 text-xs tabular-nums text-slate-700 xl:px-3 xl:py-2 xl:text-[11px]">
                      <span className="block text-slate-500 xl:hidden">Пробег</span>
                      {formatMileage((shift as any).mileage)}
                    </td>
                    <td role="cell" headers={columnId + "-status"} className="order-2 min-w-0 text-right xl:px-3 xl:py-2 xl:text-left">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase ${getStatusStyle(
                          shift.status
                        )}`}
                      >
                        {getStatusLabel(shift.status)}
                      </span>
                      {isAdmin && duration.warning && (
                        <p className="mt-1 flex items-start justify-end gap-1 text-left text-xs font-medium leading-snug text-amber-800 xl:justify-start">
                          <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true"/>
                          <span>{isDemoMode ? "Демо: " : ""}{duration.warning}</span>
                        </p>
                      )}
                    </td>
                    <td role="cell" headers={columnId + "-details"} className="order-8 col-span-2 min-w-0 xl:px-3 xl:py-2 xl:text-right">
                      <div className="flex flex-wrap items-center gap-1 xl:min-w-40 xl:justify-end">
                        {shift.is_demo_synthetic
                          ? (
                              Object.entries(
                                shift.demo_photo_metadata || {}
                              ) as Array<[DemoPhotoType, DemoPhotoMetadata]>
                            ).map(([type, metadata]) => {
                              const preview = getDemoPhotoPreview(
                                String(shift.id),
                                type
                              );
                              return (
                                <button
                                  key={type}
                                  type="button"
                                  onClick={() => {
                                    if (preview) {
                                      setDemoPreview(preview);
                                    } else {
                                      setPreviewError(
                                        "Демонстрационное фото добавлено, локальный предпросмотр завершён после перезагрузки."
                                      );
                                    }
                                  }}
                                  aria-label={`Проверить демонстрационное фото: ${getDemoPhotoLabel(type)} — ${metadata.fileName}`}
                                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-amber-50 px-2 text-[10px] font-semibold text-amber-700"
                                  title={`${getDemoPhotoLabel(type)}: ${metadata.fileName}`}
                                >
                                  {getDemoPhotoLabel(type)}
                                </button>
                              );
                            })
                          : (
                            <>
                              {(shift.photo_start_url || shift.photo_end_url) && (
                                <div role="group" aria-label="Фото одометра"
                                  className="contents xl:inline-flex xl:items-center xl:gap-1 xl:rounded-lg xl:bg-slate-50 xl:px-1">
                                  <span aria-hidden="true" className="hidden text-[10px] font-medium text-slate-600 xl:inline">Одометр</span>
                                  <PhotoLink
                                    shiftId={shift.id}
                                    type="start"
                                    hasPhoto={Boolean(shift.photo_start_url)}
                                    icon="Одометр до"
                                    desktopLabel="До"
                                    title="Одометр (старт)"
                                    isDemoMode={isDemoMode}
                                    onError={setPreviewError}
                                  />
                                  <PhotoLink
                                    shiftId={shift.id}
                                    type="end"
                                    hasPhoto={Boolean(shift.photo_end_url)}
                                    icon="Одометр после"
                                    desktopLabel="После"
                                    title="Одометр (финиш)"
                                    isDemoMode={isDemoMode}
                                    onError={setPreviewError}
                                  />
                                </div>
                              )}
                              <PhotoLink
                                shiftId={shift.id}
                                type="invoice"
                                hasPhoto={Boolean((shift as any).photo_invoice_url)}
                                icon="Накладная"
                                title="Накладная"
                                isDemoMode={isDemoMode}
                                onError={setPreviewError}
                              />
                            </>
                          )}
                        {isAdmin && !shift.is_demo_synthetic && (
                          <button
                            onClick={() => {
                              if (
                                !shift.is_demo_synthetic &&
                                typeof shift.id === "number"
                              ) {
                                setEditingShift(shift as Shift);
                              }
                              setIsEditModalOpen(true);
                            }}
                            type="button"
                            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-[#0a192f] transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-blue-700"
                            title="Редактировать"
                          >
                            Редактировать
                          </button>
                        )}
                        {shift.is_demo_synthetic && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDemoShiftId((current) =>
                                current === String(shift.id)
                                  ? null
                                  : String(shift.id)
                              )
                            }
                            className="inline-flex min-h-11 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-[10px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                            aria-expanded={
                              expandedDemoShiftId === String(shift.id)
                            }
                            aria-controls={`demo-shift-details-${shift.id}`}
                          >
                            Подробнее
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  {shift.is_demo_synthetic &&
                    expandedDemoShiftId === String(shift.id) && (
                      <tr
                        id={`demo-shift-details-${shift.id}`}
                        data-testid={`demo-shift-details-${shift.id}`}
                        role="row"
                        className="block bg-amber-50/60 xl:table-row"
                      >
                        <td role="cell" colSpan={8} className="block px-3 py-3 xl:table-cell xl:px-4 xl:py-4">
                          <div className="rounded-xl border border-amber-200 bg-white p-4 text-left shadow-sm">
                            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                              <div>
                                <p className="text-sm font-bold text-slate-900">
                                  Данные демонстрационной смены
                                </p>
                                <p className="text-xs text-slate-500">
                                  Хранится только в этом браузере
                                </p>
                              </div>
                              <span className="mt-2 inline-flex self-start rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase text-amber-700 sm:mt-0">
                                {getStatusLabel(shift.status)}
                              </span>
                            </div>

                            <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                              <div>
                                <dt className="text-slate-500">Водитель</dt>
                                <dd className="font-semibold text-slate-900">
                                  {shift.driver_name || "—"}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-slate-500">Машина</dt>
                                <dd className="font-semibold text-slate-900">
                                  {shift.truck_name || "—"}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-slate-500">Объект</dt>
                                <dd className="font-semibold text-slate-900">
                                  {shift.site_name || "—"}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-slate-500">Начало</dt>
                                <dd className="font-semibold text-slate-900">
                                  {isValidDate(shift.start_time)
                                    ? formatForDisplay(
                                        shift.start_time!,
                                        timezone,
                                        "DD.MM.YYYY HH:mm"
                                      )
                                    : "—"}
                                </dd>
                              </div>
                              <div className="sm:col-span-2">
                                <dt className="text-slate-500">Комментарий</dt>
                                <dd className="whitespace-pre-wrap font-semibold text-slate-900">
                                  {shift.comment?.trim() ||
                                    "Комментарий пока не добавлен"}
                                </dd>
                              </div>
                            </dl>

                            <div className="mt-4">
                              <p className="text-xs font-semibold text-slate-700">
                                Фотографии
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                {shift.workExample && <DemoSamplePhoto exampleId={shift.workExample} />}
                                {(Object.entries(shift.demo_photo_metadata || {}) as Array<
                                  [DemoPhotoType, DemoPhotoMetadata]
                                >).map(([type, metadata]) => (
                                  <span
                                    key={type}
                                    className="inline-flex max-w-full items-center rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800"
                                    title={metadata.fileName}
                                  >
                                    {getDemoPhotoLabel(type)}
                                  </span>
                                ))}
                                {!shift.workExample && !Object.keys(shift.demo_photo_metadata || {}).length && (
                                  <span className="text-xs text-slate-500">
                                    Фотографии пока не добавлены
                                  </span>
                                )}
                              </div>
                            </div>

                            <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">
                              В рабочем аккаунте администратор может
                              редактировать время смены, завершать её, добавлять
                              комментарии и фотографии, отменять или исключать
                              её из учёта. Эту демонстрационную смену завершите
                              в режиме водителя.
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                  );
                })
              ) : (
                <tr role="row" className="block xl:table-row">
                  <td role="cell" colSpan={8} className="block px-3 py-12 text-center xl:table-cell">
                    <h3 className="text-lg font-semibold text-[#1B254B]">
                      {hasActiveFilters ? "Нет данных, соответствующих фильтрам" : "Смен пока нет"}
                    </h3>
                    <p className="mt-2 text-sm text-slate-500">
                      {hasActiveFilters
                        ? "Попробуйте изменить фильтры или сбросить их."
                        : "Когда водитель начнет смену, она появится здесь. Для проверки можно создать смену вручную на главной странице."}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {hasMore && !loading && (
          <div className="flex justify-center border-t border-slate-50 p-4">
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="flex items-center gap-2 rounded-lg bg-indigo-50 px-6 py-2 text-sm font-semibold text-[#0a192f] transition-colors hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loadingMore ? "Загрузка..." : "Загрузить еще"}
              {displayTotalCount > 0 &&
                ` (${displayShifts.length}/${displayTotalCount})`}
            </button>
          </div>
        )}
      </div>

      {isEditModalOpen && editingShift && (
        <Suspense
          fallback={
            <div className="p-8 text-center text-sm text-slate-400">
              Загрузка...
            </div>
          }
        >
          <EditShiftModal
            isOpen={isEditModalOpen}
            onClose={() => {
              setIsEditModalOpen(false);
              setEditingShift(null);
            }}
            onSave={(updatedShift, options) => {
              if (updatedShift) {
                setEditingShift((current) =>
                  current ? { ...current, ...updatedShift } : current
                );
                setShifts((prev) =>
                  prev.map((item) =>
                    item.id === updatedShift.id
                      ? { ...item, ...updatedShift }
                      : item
                  )
                );
              }

              if (options?.refreshList !== false) {
                void fetchShifts({
                  pageNumber: page,
                  showLoader: false,
                  preserveVisiblePages: true,
                });
              }
            }}
            shift={editingShift}
            timezone={timezone}
            timezoneLoaded={timezoneLoaded}
          />
        </Suspense>
      )}
      <DemoPhotoPreviewDialog
        preview={demoPreview}
        onClose={() => setDemoPreview(null)}
      />
    </div>
  );
};

export default Shifts;
