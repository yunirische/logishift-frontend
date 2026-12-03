import { fireEvent, render, screen } from "@testing-library/react";
import { cloneElement } from "react";
import { TrendsChart } from "../TrendsChart";
import { AnalyticsTrend } from "../../../types";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  BarChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="recharts-bar-chart">{children}</div>
  ),
  Bar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: ({ content }: { content: React.ReactElement }) =>
    cloneElement(content, {
      active: true,
      label: "2026-07-26",
      payload: [{ name: "hours", value: 4.5 }],
    }),
  Cell: () => null,
}));

const trend = (
  date: string,
  shiftsCount: number = 1
): AnalyticsTrend => ({
  date,
  shifts_count: shiftsCount,
  hours_worked: shiftsCount * 8,
  salary_paid: shiftsCount * 1000,
});

describe("TrendsChart sparse demo data", () => {
  it("shows the compact low-data state instead of a large chart for one point", () => {
    render(
      <TrendsChart
        data={[trend("2026-07-27")]}
        days={30}
        showLowDataState
      />
    );

    expect(
      screen.getByRole("heading", {
        name: "Недостаточно данных для динамики",
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "В демо пока мало завершённых смен. Графики заполняются по мере накопления данных."
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("analytics-trends-chart")
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("recharts-bar-chart")).not.toBeInTheDocument();
  });

  it("keeps the existing chart when at least two distinct valid dates exist", () => {
    render(
      <TrendsChart
        data={[trend("2026-07-26"), trend("2026-07-27", 2)]}
        days={30}
        showLowDataState
      />
    );

    expect(screen.getByTestId("analytics-trends-chart")).toBeInTheDocument();
    expect(screen.getByTestId("recharts-bar-chart")).toBeInTheDocument();
    expect(
      screen.queryByText("Недостаточно данных для динамики")
    ).not.toBeInTheDocument();
  });

  it("keeps the empty state when an ordinary account has no trends", () => {
    render(<TrendsChart data={[]} days={30} />);

    expect(screen.getByText("Нет данных за выбранный период")).toBeVisible();
    expect(screen.queryByTestId("analytics-trends-chart")).not.toBeInTheDocument();
  });

  it("switches the active metric and renders fractional hours without rounding to whole hours", () => {
    render(<TrendsChart data={[trend("2026-07-26")]} days={30} />);

    const shifts = screen.getByRole("button", { name: "Смены" });
    const hours = screen.getByRole("button", { name: "Часы" });
    expect(shifts).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(hours);
    expect(hours).toHaveAttribute("aria-pressed", "true");
    expect(shifts).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("4 ч 30 мин", { exact: true })).toBeVisible();
  });
});
