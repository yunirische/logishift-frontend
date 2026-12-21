import { useState } from "react";
import { API_ENDPOINTS } from "../constants";
import { get, patch, type ApiError } from "../services/api";

const endpoints = {
  trucks: API_ENDPOINTS.TRUCKS,
  drivers: API_ENDPOINTS.USERS,
  sites: API_ENDPOINTS.SITES,
};
type Category = keyof typeof endpoints;
type Resource = {
  id: number;
  name?: string;
  full_name?: string;
  plate?: string;
  is_active?: boolean;
  role?: string;
};

const categories: Category[] = ["trucks", "drivers", "sites"];
const labels = { trucks: "Машины", drivers: "Водители", sites: "Объекты" };

export default function BillingResources({ refresh }: { refresh: () => Promise<unknown> }) {
  const [resources, setResources] = useState<Record<Category, Resource[]> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    const [trucks, drivers, sites] = await Promise.all([
      get(endpoints.trucks),
      get(endpoints.drivers),
      get(endpoints.sites, { include_inactive: "true" }),
    ]);
    setResources({
      trucks,
      drivers: drivers.filter((item: Resource) => item.role === "driver" || item.role === "archived_driver"),
      sites,
    });
  };

  const run = async (category?: Category, item?: Resource, active?: boolean) => {
    setBusy(true);
    setError("");
    try {
      if (category && item) {
        await patch(`${endpoints[category]}/${item.id}`, category === "drivers"
          ? { role: active ? "archived_driver" : "driver" }
          : { is_active: !active });
        await refresh();
      }
      await load();
    } catch (failure) {
      const code: string | undefined = (failure as ApiError).backendCode;
      setError(code === "DRIVER_SHIFT_OPEN" ? "Сначала завершите открытую смену водителя."
        : code === "LIMIT_REACHED" ? "Достигнут лимит тарифа."
        : "Не удалось обновить ресурсы. Повторите попытку.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 space-y-3">
      <button className="min-h-11 underline" disabled={busy} onClick={() => void run()}>
        {resources ? "Обновить список" : "Управлять активными ресурсами"}
      </button>
      {error && <p role="alert">{error}</p>}
      {resources && categories.map(category => (
        <section key={category}>
          <h3 className="font-semibold">{labels[category]}</h3>
          <ul>
            {resources[category].map(item => {
              const active = category === "drivers" ? item.role === "driver" : item.is_active !== false;
              return (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-3 border-b">
                  <span>{item.full_name || item.name || item.plate || item.id}</span>
                  <button className="min-h-11 underline" disabled={busy} onClick={() => void run(category, item, active)}>
                    {active ? "Отключить" : "Вернуть"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
