import { getShiftDuration, formatShiftDurationMs, formatWorkedHours } from "../shiftDuration";

const start_time = "2026-12-01T22:00:00+05:00";
const now = Date.parse("2026-12-03T02:00:00+05:00");

describe("registry shift duration", () => {
  it("uses elapsed timestamps across midnight and time zones", () => {
    expect(getShiftDuration({status:"finished", start_time, end_time:"2026-12-02T02:30:00+05:00"}, now))
      .toEqual({label:"4 ч 30 мин", warning:null});
    expect(getShiftDuration({status:"completed", start_time, end_time:"2026-12-01T21:30:00Z"}, now).label).toBe("4 ч 30 мин");
  });
  it("distinguishes a long completed shift from an unfinished active shift", () => {
    expect(getShiftDuration({status:"finished", start_time, end_time:"2026-12-03T02:00:00+05:00"}, now))
      .toEqual({label:"28 ч", warning:"Необычная длительность — проверьте"});
    expect(getShiftDuration({status:"active", start_time}, now))
      .toEqual({label:"28 ч", warning:"Не завершена более 24 ч"});
    expect(getShiftDuration({status:"active", start_time}, Date.parse(start_time)+86400000).warning).toBeNull();
  });
  it("does not warn on excluded, cancelled, pending or synthetic active shifts", () => {
    expect(getShiftDuration({status:"active", start_time, is_excluded:true}, now).warning).toBeNull();
    expect(getShiftDuration({status:"finished", start_time, end_time:"2026-12-03T02:00:00+05:00", is_excluded:true}, now).warning).toBeNull();
    for (const status of ["cancelled","awaiting_odo_start","awaiting_odo_end","awaiting_invoice","pending_invoice","pending_site","pending_truck"]) {
      expect(getShiftDuration({status,start_time},now)).toEqual({label:"—",warning:null});
    }
    expect(getShiftDuration({status:"active",start_time,is_demo_synthetic:true},now)).toEqual({label:"Идёт смена",warning:null});
  });
  it("does not invent a duration from invalid, reversed or missing timestamps", () => {
    for (const end_time of [undefined,"invalid","2026-11-30T00:00:00Z"]) {
      expect(getShiftDuration({status:"finished",start_time,end_time},now)).toEqual({label:"—",warning:null});
    }
    expect(getShiftDuration({status:"active",start_time:"invalid"},now).label).toBe("—");
    expect(getShiftDuration({status:"active",start_time},Date.parse(start_time)-1).label).toBe("—");
  });
  it("formats zero, sub-minute, exact hours and minutes", () => {
    expect(formatShiftDurationMs(0)).toBe("0 мин");
    expect(formatShiftDurationMs(1000)).toBe("Меньше 1 мин");
    expect(formatShiftDurationMs(3600000)).toBe("1 ч");
    expect(formatShiftDurationMs(6*60000)).toBe("6 мин");
  });
});

describe("analytics worked hours format", () => {
  it.each([
    [0, "0 мин"],
    [0.25, "15 мин"],
    [4.5, "4 ч 30 мин"],
    [1 + 59.4 / 60, "1 ч 59 мин"],
    [1 + 59.6 / 60, "2 ч"],
    [26.25, "26 ч 15 мин"],
    [Number.NaN, "—"],
  ] as const)("formats %s hours as %s", (hours, expected) => {
    expect(formatWorkedHours(hours)).toBe(expected);
  });
});
