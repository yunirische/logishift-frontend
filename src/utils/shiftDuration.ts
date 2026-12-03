export const SHIFT_DURATION_WARNING_MS = 24 * 60 * 60 * 1000;

type DurationInput = {
  status?: string;
  start_time?: string | null;
  end_time?: string | null;
  is_excluded?: boolean;
  is_demo_synthetic?: boolean;
};

export function formatShiftDurationMs(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  if (minutes === 0) return ms === 0 ? "0 мин" : "Меньше 1 мин";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? hours + " ч" : "", rest ? rest + " мин" : ""].filter(Boolean).join(" ");
}

export function formatWorkedHours(hours: number | null | undefined): string {
  if (hours == null || !Number.isFinite(hours) || hours < 0) return "—";
  return formatShiftDurationMs(Math.round(hours * 60) * 60000);
}

export function getShiftDuration(shift: DurationInput, now: number): {
  label: string;
  warning: string | null;
} {
  const status = (shift.status || "").toLowerCase();
  const finished = status === "finished" || status === "completed";
  const active = status === "active" && !shift.end_time;
  const empty = { label: "—", warning: null };
  if ((!finished && !active) || !shift.start_time) return empty;
  const start = Date.parse(shift.start_time);
  if (!Number.isFinite(start)) return empty;
  // Browser-only demo shifts can use a fixed example start, unrelated to wall-clock time.
  if (active && shift.is_demo_synthetic) return { label: "Идёт смена", warning: null };
  const end = finished ? Date.parse(shift.end_time || "") : now;
  const ms = end - start;
  if (!Number.isFinite(ms) || ms < 0) return empty;
  const warning = !shift.is_excluded && ms > SHIFT_DURATION_WARNING_MS
    ? finished ? "Необычная длительность — проверьте" : "Не завершена более 24 ч"
    : null;
  return { label: formatShiftDurationMs(ms), warning };
}
