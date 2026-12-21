import React, { useCallback, useEffect, useMemo, useState, Suspense } from "react";
import { API_ENDPOINTS } from "../constants";
import api, { getCurrentShift, getAnalyticsUsage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useDemoSession } from "../context/DemoSessionContext";
import { isDemoTenantId } from "../config/demo";
import { DriverState, UserRole, AnalyticsUsage } from "../types";
import {
  Clock,
  Truck,
  Plus,
  User,
  Building2,
  RefreshCw,
} from "lucide-react";
import { DriverView } from "../views/DriverView";
import { useTenantBillingSummary } from "../hooks/useTenantBillingSummary";

// Dynamic import for manual shift modal
const ManualShiftModal = React.lazy(() => import("./ManualShiftModal"));

type DashboardActiveShift = {
  id?: string | number;
  driver_name: string;
  truck_name: string;
  site_name: string;
  start_time: string;
  is_demo_synthetic?: boolean;
};

// Вспомогательная функция проверки URL фото
const isValidPhotoUrl = (url: any): boolean => {
  return url && typeof url === 'string' && url.startsWith('/');
};

// Вспомогательный компонент для карточки лимитов
// Bundle optimization: memo to prevent unnecessary re-renders (rerender-memo)
const UsageCard: React.FC<{
  label: string;
  icon: React.ReactNode;
  current: number;
  limit: number;
}> = React.memo(({ label, icon, current, limit }) => {
  let percentage = 0;
  let isNearLimit = false;
  let isUnlimited = false;
  if (limit === -1) {
    // безлимитный тариф
    percentage = 100; // показываем полную полоску серым
    isNearLimit = false;
    isUnlimited = true;
  } else if (limit > 0) {
    percentage = Math.round((current / limit) * 100);
    isNearLimit = percentage >= 80;
  } else {
    // limit === 0 или отрицательный (не -1)
    percentage = 0;
    isNearLimit = false;
  }
  const displayLimit = limit === -1 ? "∞" : limit;

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-sm font-medium text-slate-600">{label}</span>
        </div>
        <span className={`text-sm font-semibold ${isNearLimit ? 'text-orange-500' : isUnlimited ? 'text-slate-600' : 'text-slate-800'}`}>
          {current} / {displayLimit}
        </span>
      </div>
      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            isUnlimited ? 'bg-slate-300' :
            isNearLimit ? 'bg-orange-500' : 'bg-[#0a192f]'
          }`}
          style={{ width: `${Math.min(percentage, 100)}%` }}
        ></div>
      </div>
      {isNearLimit && (
        <p className="mt-1 text-xs font-medium text-amber-800">
          {current >= limit ? "Лимит достигнут" : "Близко к лимиту"}
        </p>
      )}
    </div>
  );
});

const Dashboard: React.FC<{ onNavigate: (tab: string) => void }> = ({
  onNavigate,
}) => {
  const { user } = useAuth();
  const { activeShift: demoActiveShift } = useDemoSession();
  const currentUser = user;
  const {
    billing,
    isLoading: isBillingLoading,
    refreshBilling: refreshBillingSummary,
  } = useTenantBillingSummary();
  const [loading, setLoading] = useState(true);
  const [shiftCheckComplete, setShiftCheckComplete] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [stats, setStats] = useState<{
    activeShifts: number;
    activeDrivers: number;
    totalShifts: number;
    trucksInWork?: number;
    activeShiftsDetails: DashboardActiveShift[];
  }>({
    activeShifts: 0,
    activeDrivers: 0,
    totalShifts: 0,
    activeShiftsDetails: [],
  });

  // Usage limits from Analytics API (/api/v1/analytics/usage) - single source of truth
  const [usage, setUsage] = useState<AnalyticsUsage | null>(null);

  const isAdminView =
    currentUser?.role === UserRole.ADMIN ||
    currentUser?.role === UserRole.FOREMAN;
  const isDemoMode = isDemoTenantId(currentUser?.tenant_id);
  const displayStats = useMemo(() => {
    if (!isDemoMode || !demoActiveShift) return stats;

    return {
      ...stats,
      activeShifts: stats.activeShifts + 1,
      activeDrivers: stats.activeDrivers + 1,
      activeShiftsDetails: [
        {
          id: demoActiveShift.id,
          driver_name: demoActiveShift.driverName,
          truck_name: demoActiveShift.truckName,
          site_name: demoActiveShift.siteName,
          start_time: demoActiveShift.startedAt,
          is_demo_synthetic: true,
        },
        ...stats.activeShiftsDetails,
      ],
    };
  }, [demoActiveShift, isDemoMode, stats]);

  const isLoading = loading || !shiftCheckComplete;
  const onboardingSteps = [
    {
      label: "Добавьте объект работы",
      done: Boolean(usage?.sites.current),
      tab: "objects",
    },
    {
      label: "Добавьте машину или технику",
      done: Boolean(usage?.trucks.current),
      tab: "fleet",
    },
    {
      label: "Пригласите водителя",
      done: Boolean(usage?.drivers.current),
      tab: "drivers",
    },
    {
      label: "Проверьте первую смену в реестре",
      done: stats.totalShifts > 0,
      tab: "shifts",
    },
  ];
  const shouldHighlightOnboarding =
    isAdminView && usage !== null && onboardingSteps.some((step) => !step.done);
  const currentPlanLabel = isBillingLoading
    ? "Загрузка тарифа..."
    : (billing?.effective_plan ?? billing?.current_plan)?.name || "Не удалось загрузить тариф";

  const refreshStatus = useCallback(async () => {
    try {
      // Check shift status for state synchronization
      const shiftRes = await getCurrentShift();
      setShiftCheckComplete(true);

      // Sync user state if different from DB
      if (currentUser) {
        let realStateInDb = currentUser.current_state;

        if (shiftRes) {
          realStateInDb = shiftRes.status as DriverState;
        } else {
          realStateInDb = DriverState.IDLE;
        }

        if (currentUser.current_state !== realStateInDb) {
          const updatedUser = { ...currentUser, current_state: realStateInDb };
          api.setUserInfo(updatedUser);
        }
      }
    } catch (e: any) {
      console.error("Ошибка синхронизации стейта:", e);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    refreshStatus();
    const interval = setInterval(refreshStatus, 30000);
    return () => clearInterval(interval);
  }, [refreshStatus]);

  const fetchDashboardStats = useCallback(async () => {
    if (!isAdminView) return;
    try {
      // Fetch dashboard stats and analytics usage in parallel
      // Usage data from Analytics API (/api/v1/analytics/usage) - single source of truth
      const [statsRes, usageRes] = await Promise.all([
        api.get(API_ENDPOINTS.DASHBOARD_STATS),
        getAnalyticsUsage().catch(() => null), // Gracefully handle analytics errors
        refreshBillingSummary(),
      ]);

      // Handle both camelCase (frontend) and snake_case (backend) field names
      const activeShifts = statsRes.activeShifts ?? statsRes.active_shifts ?? 0;
      const activeDrivers = statsRes.activeDrivers ?? statsRes.active_drivers ?? 0;
      const totalShifts = statsRes.totalShifts ?? statsRes.total_shifts ?? 0;
      const trucksInWork = statsRes.trucksInWork ?? statsRes.trucks_in_work;
      const activeShiftsDetails = statsRes.activeShiftsDetails ?? statsRes.active_shifts_details ?? [];

      setStats({
        activeShifts,
        activeDrivers,
        totalShifts,
        trucksInWork,
        activeShiftsDetails,
      });

      // Set usage from Analytics API (single source of truth across all views)
      if (usageRes) {
        setUsage(usageRes);
      }
    } catch (e) {
      console.error("Failed to fetch dashboard stats:", e);
    }
  }, [isAdminView, refreshBillingSummary]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await fetchDashboardStats();
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    // Initial fetch
    fetchDashboardStats();

    // Polling every 60 seconds for dashboard stats
    const interval = setInterval(fetchDashboardStats, 60000);

    // Window focus refresh
    const handleFocus = () => fetchDashboardStats();
    window.addEventListener('focus', handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [fetchDashboardStats]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <div className="w-12 h-12 border-4 border-[#0a192f] border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-[10px] font-semibold text-slate-400 uppercase tracking-widest">
          Загрузка текущих смен...
        </p>
      </div>
    );
  }

  // === ADMIN VIEW ===
  if (isAdminView) {
    return (
      <div className="space-y-4 md:space-y-5 animate-in fade-in">
        {/* Две метрики и отдельное действие */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
          <div role="group" aria-label="Сводка смен" className="grid grid-cols-2 gap-3 lg:max-w-xl lg:flex-1">
            <div className="relative min-h-24 bg-white p-3 md:p-4 rounded-lg border border-slate-100 shadow-sm">
              <Clock size={20} className="absolute right-3 top-3 text-slate-400" aria-hidden="true" />
              <p className="pr-6 text-3xl leading-9 font-semibold text-[#1B254B]">
                {displayStats.activeShifts}
              </p>
              <p className="text-xs leading-4 md:text-sm md:leading-5 font-medium text-slate-600 mt-1">
                Активные смены
              </p>
            </div>
            <div className="relative min-h-24 bg-white p-3 md:p-4 rounded-lg border border-slate-100 shadow-sm">
              <Truck size={20} className="absolute right-3 top-3 text-emerald-600" aria-hidden="true" />
              <p className="pr-6 text-3xl leading-9 font-semibold text-[#1B254B]">
                {displayStats.activeDrivers}
              </p>
              <p className="text-xs leading-4 md:text-sm md:leading-5 font-medium text-slate-600 mt-1">
                Водителей на смене
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowManualModal(true)}
            disabled={billing?.shift_access?.create === false}
            className="min-h-11 w-full lg:w-auto shrink-0 px-3 py-2 bg-amber-500 text-slate-900 text-sm font-semibold rounded-lg hover:bg-amber-600 transition-colors flex items-center justify-center gap-2"
          >
            <Plus size={18} className="shrink-0" aria-hidden="true" />
            Создать смену за водителя
          </button>
        </div>

        {shouldHighlightOnboarding && (
          <div className="bg-white p-8 rounded-lg border border-slate-100 shadow-sm">
            <h3 className="text-lg font-semibold text-[#1B254B] mb-2">
              Начните работу за 4 шага
            </h3>
            <p className="text-sm text-slate-500 mb-6">
              После этого водитель сможет открыть смену с телефона, а диспетчер увидит ее в реестре.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {onboardingSteps.map((step, index) => {
                const content = <>
                  <div
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                      step.done
                        ? "bg-emerald-500 text-white"
                        : "bg-[#0a192f] text-white"
                    }`}
                  >
                    {step.done ? "✓" : index + 1}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#1B254B]">{step.label}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      {step.done ? "Шаг уже выполнен." : "Следующий шаг настройки кабинета."}
                    </p>
                  </div>
                </>;

                return step.done ? (
                  <div
                    key={step.label}
                    className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3"
                  >
                    {content}
                  </div>
                ) : (
                  <button
                    key={step.label}
                    type="button"
                    aria-label={step.label}
                    onClick={() => onNavigate(step.tab)}
                    className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left transition-colors hover:border-[#0a192f]/30 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a192f] focus-visible:ring-offset-2"
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Активные смены */}
        {displayStats.activeShiftsDetails.length > 0 && (
          <div className="bg-white p-8 rounded-lg border border-slate-100 shadow-sm">
            <h3 className="text-lg font-semibold text-[#1B254B] mb-6">Активные смены</h3>
            <div className="space-y-4">
              {displayStats.activeShiftsDetails.map((shift, index) => (
                <div key={shift.id ?? index} className="flex items-center justify-between p-4 border border-slate-100 rounded-lg hover:bg-slate-50">
                  <div>
                    <div className="font-bold text-[#1B254B]">
                      {shift.driver_name} — {shift.truck_name} — {shift.site_name}
                    </div>
                    <div className="text-xs text-slate-400">
                      Старт: {shift.start_time ? new Date(shift.start_time).toLocaleString() : 'В процессе оформления'}
                    </div>
                    {shift.is_demo_synthetic && (
                      <div className="mt-1 text-xs font-semibold text-amber-700">
                        Демонстрационная смена
                      </div>
                    )}
                  </div>
                  <span className="px-3 py-1 bg-emerald-50 text-emerald-600 text-xs font-bold rounded-full">
                    В работе
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Лимиты тарифа */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h3 className="min-w-0 text-sm font-semibold text-slate-700">Лимиты тарифа</h3>
            <div className="flex shrink-0 items-center gap-2">
              <span className="max-w-24 md:max-w-none px-2 py-1 bg-indigo-100 text-[#0a192f] text-xs font-bold rounded-full">
                {currentPlanLabel}
              </span>
              <button
                onClick={handleManualRefresh}
                disabled={isRefreshing}
                className="min-h-11 min-w-11 flex items-center justify-center bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
                title="Обновить статистику"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-4">
            {usage && (
              <>
                <UsageCard
                  label="Машины"
                  icon={<Truck size={18} className="shrink-0 text-[#0a192f]" />}
                  current={usage.trucks.current}
                  limit={usage.trucks.limit}
                />
                <UsageCard
                  label="Водители"
                  icon={<User size={18} className="shrink-0 text-[#0a192f]" />}
                  current={usage.drivers.current}
                  limit={usage.drivers.limit}
                />
                <UsageCard
                  label="Объекты"
                  icon={<Building2 size={18} className="shrink-0 text-[#0a192f]" />}
                  current={usage.sites.current}
                  limit={usage.sites.limit}
                />
              </>
            )}
          </div>
        </div>

        {/* Модальное окно для ручной смены */}
        {billing?.shift_access?.create === false && (
          <p className="text-sm text-amber-900">Создание смен недоступно. Проверьте условия доступа в разделе «Тариф».</p>
        )}
        {showManualModal && billing?.shift_access?.create !== false && (
          <Suspense fallback={<div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-lg p-8 text-center">Загрузка...</div>
          </div>}>
            <ManualShiftModal
              isOpen={showManualModal}
              onClose={() => setShowManualModal(false)}
              onSave={async () => {
                setShowManualModal(false);
                // Refresh stats and usage
                const [statsRes, usageRes] = await Promise.all([
                  api.get(API_ENDPOINTS.DASHBOARD_STATS),
                  getAnalyticsUsage().catch(() => null),
                  refreshBillingSummary(),
                ]);

                // Handle both camelCase (frontend) and snake_case (backend) field names
                const activeShifts = statsRes.activeShifts ?? statsRes.active_shifts ?? 0;
                const activeDrivers = statsRes.activeDrivers ?? statsRes.active_drivers ?? 0;
                const totalShifts = statsRes.totalShifts ?? statsRes.total_shifts ?? 0;
                const trucksInWork = statsRes.trucksInWork ?? statsRes.trucks_in_work;
                const activeShiftsDetails = statsRes.activeShiftsDetails ?? statsRes.active_shifts_details ?? [];

                setStats({
                  activeShifts,
                  activeDrivers,
                  totalShifts,
                  trucksInWork,
                  activeShiftsDetails,
                });

                if (usageRes) {
                  setUsage(usageRes);
                }
              }}
              timezone={"Europe/Moscow"}
            />
          </Suspense>
        )}

      </div>
    );
  }

  // === DRIVER VIEW ===
  // For drivers, use standard DriverView component (single source of truth)
  if (!isAdminView) {
    return <DriverView />;
  }

  // Fallback - should never reach here due to early returns above
  return null;
};

export default Dashboard;
