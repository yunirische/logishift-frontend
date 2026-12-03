import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Shifts from "../Shifts";
import { API_ENDPOINTS } from "../../constants";

const {
  mockGetTenantBilling,
  mockApiGet,
  mockGetUserInfo,
  mockGetAuthToken,
  mockOpenShiftFilePreview,
  mockUseDemoSession,
  mockGetDemoPhotoPreview,
} = vi.hoisted(() => ({
  mockGetTenantBilling: vi.fn(),
  mockApiGet: vi.fn(),
  mockGetUserInfo: vi.fn(),
  mockGetAuthToken: vi.fn(),
  mockOpenShiftFilePreview: vi.fn(),
  mockUseDemoSession: vi.fn(),
  mockGetDemoPhotoPreview: vi.fn(),
}));

vi.mock("../../config/demo", () => ({
  isDemoTenantId: vi.fn((tenantId?: number | null) => tenantId === 999),
}));

vi.mock("../../services/api", () => ({
  default: {
    get: mockApiGet,
    getUserInfo: mockGetUserInfo,
    getAuthToken: mockGetAuthToken,
  },
  getTenantBilling: mockGetTenantBilling,
  openShiftFilePreview: mockOpenShiftFilePreview,
}));

vi.mock("../../context/DemoSessionContext", () => ({
  useDemoSession: () => mockUseDemoSession(),
}));

beforeEach(() => {
  mockGetTenantBilling.mockResolvedValue({ report_exports: { excel: true, photos_zip: true } });
  mockUseDemoSession.mockReturnValue({
    activeShift: null,
    finishedShifts: [],
    getDemoPhotoPreview: mockGetDemoPhotoPreview,
  });
});

describe("Shifts demo ZIP export", () => {
  const originalFetch = global.fetch;
  const originalCreateObjectUrl = URL.createObjectURL;
  const originalRevokeObjectUrl = URL.revokeObjectURL;
  let anchorClickSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUserInfo.mockReturnValue({
      id: 1,
      tenant_id: 999,
      role: "admin",
      full_name: "Демо Администратор",
    });
    mockGetAuthToken.mockReturnValue("demo-token");
    mockApiGet.mockImplementation((endpoint: string) => {
      if (endpoint === API_ENDPOINTS.TENANT_SETTINGS) {
        return Promise.resolve({ timezone: "Europe/Moscow" });
      }
      if (endpoint === API_ENDPOINTS.DRIVERS) {
        return Promise.resolve([]);
      }
      if (endpoint === API_ENDPOINTS.TRUCKS) {
        return Promise.resolve([]);
      }
      if (endpoint === API_ENDPOINTS.SITES) {
        return Promise.resolve([]);
      }
      if (endpoint.startsWith(`${API_ENDPOINTS.SHIFTS}?`)) {
        return Promise.resolve({ data: [], total: 0 });
      }
      return Promise.resolve([]);
    });

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: {
        get: vi.fn((header: string) =>
          header === "Content-Disposition"
            ? 'attachment; filename="shift_photos_demo.zip"'
            : "application/zip"
        ),
      },
      blob: vi.fn().mockResolvedValue(new Blob(["zip"])),
    } as any);
    URL.createObjectURL = vi.fn(() => "blob:test-url");
    URL.revokeObjectURL = vi.fn();
    anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
    anchorClickSpy.mockRestore();
  });

  it("keeps the demo ZIP button enabled and uses the standard GET export endpoint", async () => {
    render(<Shifts />);

    const zipButton = await screen.findByRole("button", {
      name: "Выгрузить фото ZIP",
    });

    expect(zipButton).toBeEnabled();

    fireEvent.click(zipButton);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining(API_ENDPOINTS.REPORTS_PHOTOS_ZIP),
        expect.objectContaining({
          headers: { Authorization: "Bearer demo-token" },
        })
      );
    });
  });
});

describe("Shifts cancelled visibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUserInfo.mockReturnValue({
      id: 1,
      tenant_id: 1,
      role: "admin",
      full_name: "Администратор",
    });
    mockGetAuthToken.mockReturnValue("admin-token");
    mockApiGet.mockImplementation((endpoint: string) => {
      if (endpoint === API_ENDPOINTS.TENANT_SETTINGS) {
        return Promise.resolve({ timezone: "Europe/Moscow" });
      }
      if (endpoint === API_ENDPOINTS.DRIVERS) {
        return Promise.resolve([]);
      }
      if (endpoint === API_ENDPOINTS.TRUCKS) {
        return Promise.resolve([]);
      }
      if (endpoint === API_ENDPOINTS.SITES) {
        return Promise.resolve([]);
      }
      if (endpoint.startsWith(`${API_ENDPOINTS.SHIFTS}?`)) {
        const url = new URL(endpoint);
        const accounting = url.searchParams.get("accounting");
        if (accounting === "all") {
          return Promise.resolve({
            data: [
              {
                id: 42,
                driver_name: "Иван Петров",
                truck_name: "КамАЗ",
                site_name: "База",
                status: "cancelled",
                is_excluded: true,
                exclusion_reason: "Водитель ошибочно начал вторую смену",
                created_at: "2026-07-07T09:00:00.000Z",
              },
            ],
            total: 1,
          });
        }
        return Promise.resolve({ data: [], total: 0 });
      }
      return Promise.resolve([]);
    });
  });

  it("adds a quick toggle that switches the shifts query to accounting=all", async () => {
    render(<Shifts />);

    await waitFor(() => {
      expect(mockApiGet).toHaveBeenCalledWith(
        expect.stringContaining(`${API_ENDPOINTS.SHIFTS}?`)
      );
    });

    expect(
      mockApiGet.mock.calls.some(
        ([endpoint]) =>
          typeof endpoint === "string" &&
          endpoint.startsWith(`${API_ENDPOINTS.SHIFTS}?`) &&
          endpoint.includes("accounting=included")
      )
    ).toBe(true);

    fireEvent.click(
      await screen.findByRole("button", { name: "Показать отмененные" })
    );

    await waitFor(() => {
      expect(
        mockApiGet.mock.calls.some(
          ([endpoint]) =>
            typeof endpoint === "string" &&
            endpoint.startsWith(`${API_ENDPOINTS.SHIFTS}?`) &&
            endpoint.includes("accounting=all")
        )
      ).toBe(true);
    });
  });

  it("shows cancelled rows with a visible reason when the quick toggle is enabled", async () => {
    render(<Shifts />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Показать отмененные" })
    );

    expect(await screen.findByText("ОТМЕНЕНА")).toBeInTheDocument();
    expect(
      screen.getByText("Причина: Водитель ошибочно начал вторую смену")
    ).toBeInTheDocument();
    expect(screen.getByText("НЕ УЧИТЫВАТЬ")).toBeInTheDocument();
    const realRow = screen.getByText("#42").closest("tr");
    expect(realRow).not.toBeNull();
    expect(
      within(realRow as HTMLElement).getByTitle("Редактировать")
    ).toBeInTheDocument();
    expect(
      within(realRow as HTMLElement).queryByRole("button", {
        name: "Подробнее",
      })
    ).not.toBeInTheDocument();
  });
});

describe("Shifts demo session projection", () => {
  const scrollIntoView = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });
    mockGetUserInfo.mockReturnValue({
      id: 1,
      tenant_id: 999,
      role: "admin",
      full_name: "Демо Администратор",
    });
    mockGetAuthToken.mockReturnValue("demo-token");
    mockUseDemoSession.mockReturnValue({
      activeShift: {
        id: "demo-shift:active",
        driverId: 77,
        driverName: "Демо Водитель",
        truckId: 12,
        truckName: "КамАЗ",
        siteId: 31,
        siteName: "Склад",
        startedAt: "2026-07-26T10:00:00.000Z",
        finishedAt: null,
        status: "active",
        odometerRequired: false,
        invoiceRequired: false,
        comment: "Комментарий из браузера",
        photos: {
          start: {
            type: "start",
            fileName: "active-meter.jpg",
            mimeType: "image/jpeg",
            size: 123,
            addedAt: "2026-07-26T10:01:00.000Z",
          },
        },
      },
      finishedShifts: [
        {
          id: "demo-shift:finished",
          driverId: 77,
          driverName: "Демо Водитель",
          truckId: 12,
          truckName: "КамАЗ",
          siteId: 31,
          siteName: "Склад",
          startedAt: "2026-07-26T08:00:00.000Z",
          finishedAt: "2026-07-26T09:00:00.000Z",
          status: "finished",
          odometerRequired: false,
          invoiceRequired: false,
          comment: null,
          photos: {
            invoice: {
              type: "invoice",
              fileName: "finished-invoice.jpg",
              mimeType: "image/jpeg",
              size: 456,
              addedAt: "2026-07-26T08:30:00.000Z",
            },
          },
        },
      ],
      getDemoPhotoPreview: mockGetDemoPhotoPreview,
    });
    mockApiGet.mockImplementation((endpoint: string) => {
      if (endpoint === API_ENDPOINTS.TENANT_SETTINGS) {
        return Promise.resolve({ timezone: "Europe/Moscow" });
      }
      if (
        endpoint === API_ENDPOINTS.DRIVERS ||
        endpoint === API_ENDPOINTS.TRUCKS ||
        endpoint === API_ENDPOINTS.SITES
      ) {
        return Promise.resolve([]);
      }
      if (endpoint.startsWith(`${API_ENDPOINTS.SHIFTS}?`)) {
        return Promise.resolve({
          data: [
            {
              id: 42,
              driver_name: "Seeded Driver",
              truck_name: "MAN",
              site_name: "База",
              status: "finished",
              start_time: "2026-07-25T08:00:00.000Z",
              end_time: "2026-07-25T09:00:00.000Z",
            },
          ],
          total: 1,
        });
      }
      return Promise.resolve([]);
    });
  });

  it("shows active and finished synthetic rows alongside seeded server rows", async () => {
    render(<Shifts />);

    expect(
      await screen.findByText(
        "Все смены компании: активные, завершённые и созданные администратором."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Демо показывает возможности тарифов Старт и выше. Созданная в демо смена хранится только в браузере и не входит в экспорт."
      )
    ).toBeInTheDocument();
    expect(await screen.findByText("#demo-shift:active")).toBeInTheDocument();
    expect(screen.getByText("#demo-shift:finished")).toBeInTheDocument();
    expect(screen.getByText("#42")).toBeInTheDocument();
    expect(screen.getAllByText("Демонстрационная смена")).toHaveLength(2);
    expect(screen.getByText("АКТИВНА")).toBeInTheDocument();
    expect(screen.getAllByText("ЗАВЕРШЕНА")).toHaveLength(2);
  });

  it("labels synthetic demo photos by their metadata type", async () => {
    render(<Shifts />);

    expect(
      await screen.findByRole("button", {
        name: "Проверить демонстрационное фото: Одометр до смены — active-meter.jpg",
      })
    ).toHaveTextContent("Одометр до смены");
    expect(
      screen.getByRole("button", {
        name: "Проверить демонстрационное фото: Накладная — finished-invoice.jpg",
      })
    ).toHaveTextContent("Накладная");
  });

  it("opens read-only details without exposing edit/write actions for synthetic rows", async () => {
    render(<Shifts />);

    const syntheticRow = (await screen.findByText("#demo-shift:active")).closest(
      "tr"
    );
    expect(syntheticRow).not.toBeNull();
    expect(
      (syntheticRow as HTMLElement).querySelector('button[title="Редактировать"]')
    ).toBeNull();
    fireEvent.click(
      within(syntheticRow as HTMLElement).getByRole("button", {
        name: "Подробнее",
      })
    );

    const details = screen.getByTestId(
      "demo-shift-details-demo-shift:active"
    );
    expect(details).toHaveTextContent("Демо Водитель");
    expect(details).toHaveTextContent("КамАЗ");
    expect(details).toHaveTextContent("Склад");
    expect(details).toHaveTextContent("Комментарий из браузера");
    expect(details).toHaveTextContent("Одометр до смены");
    expect(details).toHaveTextContent(
      "Эту демонстрационную смену завершите в режиме водителя."
    );
    expect(mockOpenShiftFilePreview).not.toHaveBeenCalled();
  });

  it("scrolls to and briefly highlights the exact requested synthetic row", async () => {
    const onFocusDemoShiftHandled = vi.fn();
    render(
      <Shifts
        focusDemoShiftId="demo-shift:active"
        onFocusDemoShiftHandled={onFocusDemoShiftHandled}
      />
    );

    const row = await screen.findByTestId(
      "demo-registry-row-demo-shift:active"
    );
    await waitFor(() => {
      expect(scrollIntoView).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "center",
      });
      expect(onFocusDemoShiftHandled).toHaveBeenCalledTimes(1);
    });
    expect(row).toHaveClass(
      "bg-amber-100",
      "ring-2",
      "ring-inset",
      "ring-amber-400"
    );
  });

  it("keeps a consumed focus highlight through a controlled rerender and removes it after 2400ms", async () => {
    const onFocusDemoShiftHandled = vi.fn();
    const view = render(
      <Shifts
        focusDemoShiftId={null}
        onFocusDemoShiftHandled={onFocusDemoShiftHandled}
      />
    );
    const row = await screen.findByTestId(
      "demo-registry-row-demo-shift:active"
    );

    vi.useFakeTimers();
    try {
      view.rerender(
        <Shifts
          focusDemoShiftId="demo-shift:active"
          onFocusDemoShiftHandled={onFocusDemoShiftHandled}
        />
      );
      expect(row).toHaveClass("bg-amber-100");
      expect(onFocusDemoShiftHandled).toHaveBeenCalledTimes(1);

      view.rerender(
        <Shifts
          focusDemoShiftId={null}
          onFocusDemoShiftHandled={onFocusDemoShiftHandled}
        />
      );
      expect(row).toHaveClass("bg-amber-100");

      act(() => {
        vi.advanceTimersByTime(2399);
      });
      expect(row).toHaveClass("bg-amber-100");

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(row).not.toHaveClass("bg-amber-100");
    } finally {
      vi.useRealTimers();
    }
  });

  it("restarts the highlight timer for a repeated exact focus request", async () => {
    const onFocusDemoShiftHandled = vi.fn();
    const view = render(
      <Shifts
        focusDemoShiftId={null}
        onFocusDemoShiftHandled={onFocusDemoShiftHandled}
      />
    );
    const row = await screen.findByTestId(
      "demo-registry-row-demo-shift:active"
    );

    vi.useFakeTimers();
    try {
      view.rerender(
        <Shifts
          focusDemoShiftId="demo-shift:active"
          onFocusDemoShiftHandled={onFocusDemoShiftHandled}
        />
      );
      act(() => {
        vi.advanceTimersByTime(1200);
      });

      view.rerender(
        <Shifts
          focusDemoShiftId={null}
          onFocusDemoShiftHandled={onFocusDemoShiftHandled}
        />
      );
      view.rerender(
        <Shifts
          focusDemoShiftId="demo-shift:active"
          onFocusDemoShiftHandled={onFocusDemoShiftHandled}
        />
      );
      expect(onFocusDemoShiftHandled).toHaveBeenCalledTimes(2);

      act(() => {
        vi.advanceTimersByTime(1200);
      });
      expect(row).toHaveClass("bg-amber-100");

      act(() => {
        vi.advanceTimersByTime(1200);
      });
      expect(row).not.toHaveClass("bg-amber-100");
    } finally {
      vi.useRealTimers();
    }
  });

  it("cleans the highlight timer on unmount without a late update warning", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const view = render(<Shifts focusDemoShiftId={null} />);
    await screen.findByTestId("demo-registry-row-demo-shift:active");

    vi.useFakeTimers();
    try {
      view.rerender(<Shifts focusDemoShiftId="demo-shift:active" />);
      view.unmount();

      act(() => {
        vi.advanceTimersByTime(2400);
      });

      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
      vi.useRealTimers();
    }
  });

  it("opens only the memory-local synthetic preview and never the server preview", async () => {
    mockGetDemoPhotoPreview.mockImplementation(
      (shiftId: string, type: string) =>
        shiftId === "demo-shift:active" && type === "start"
          ? { url: "blob:active", fileName: "active-meter.jpg" }
          : null
    );
    render(<Shifts />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Проверить демонстрационное фото: Одометр до смены — active-meter.jpg",
      })
    );

    expect(
      screen.getByRole("dialog", { name: "Локальное демонстрационное фото" })
    ).toBeInTheDocument();
    expect(mockOpenShiftFilePreview).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Закрыть предпросмотр фотографии",
      })
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a metadata-only placeholder after simulated reload", async () => {
    mockGetDemoPhotoPreview.mockReturnValue(null);
    render(<Shifts />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Проверить демонстрационное фото: Накладная — finished-invoice.jpg",
      })
    );

    expect(
      screen.getByText(
        "Демонстрационное фото добавлено, локальный предпросмотр завершён после перезагрузки."
      )
    ).toBeInTheDocument();
    expect(mockOpenShiftFilePreview).not.toHaveBeenCalled();
  });
});

describe("Registry duration and readable actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUserInfo.mockReturnValue({ id: 1, tenant_id: 1, role: "admin", full_name: "Администратор" });
    mockGetAuthToken.mockReturnValue("admin-token");
    mockApiGet.mockImplementation((endpoint: string) => {
      if (endpoint === API_ENDPOINTS.TENANT_SETTINGS) return Promise.resolve({timezone:"Europe/Moscow"});
      if (endpoint.startsWith(`${API_ENDPOINTS.SHIFTS}?`)) return Promise.resolve({ data: [
        { id: 101, status: "finished", driver_name:"Водитель А", truck_name:"КамАЗ", site_name:"Склад А", start_time:"2026-11-01T08:00:00Z", end_time:"2026-11-01T12:30:00Z", mileage: 125, photo_start_url:"/test-photo" },
        { id: 102, status: "finished", driver_name:"Водитель Б", truck_name:"МАН", site_name:"Склад Б", start_time:"2026-11-01T08:00:00Z", end_time:"2026-11-02T12:00:00Z" },
        { id: 103, status: "active", driver_name:"Водитель В", start_time:new Date(Date.now()-28*3600000).toISOString() },
        { id: 104, status: "finished", is_excluded:true, start_time:"2026-11-01T08:00:00Z", end_time:"2026-11-02T12:00:00Z" },
      ], total:4 });
      return Promise.resolve([]);
    });
  });
  it("shows elapsed time and neutral warnings without changing status or controls", async () => {
    render(<Shifts />);
    const normal = within((await screen.findByText("#101")).closest("tr")!);
    expect(normal.getByText("4 ч 30 мин")).toBeInTheDocument();
    expect(normal.getByText("125 км")).toBeInTheDocument();
    expect(normal.getByRole("button", {name:"Одометр (старт)"})).toHaveTextContent("Одометр до");
    expect(normal.getByRole("button", {name:"Редактировать"})).toBeInTheDocument();
    const long = within(screen.getByText("#102").closest("tr")!);
    expect(long.getByText("28 ч")).toBeInTheDocument();
    expect(long.getByText("ЗАВЕРШЕНА")).toBeInTheDocument();
    expect(long.getByText("Необычная длительность — проверьте")).toBeInTheDocument();
    expect(within(screen.getByText("#103").closest("tr")!).getByText("Не завершена более 24 ч")).toBeInTheDocument();
    expect(within(screen.getByText("#104").closest("tr")!).queryByText("Необычная длительность — проверьте")).toBeNull();
  });
});

describe("Registry preset site filter", () => {
  it("uses the object filter on the first request and allows removing it", async () => {
    vi.clearAllMocks();
    mockGetUserInfo.mockReturnValue({ id: 1, tenant_id: 1, role: "admin", full_name: "Администратор" });
    mockGetAuthToken.mockReturnValue("admin-token");
    mockApiGet.mockImplementation((endpoint: string) => {
      if (endpoint === API_ENDPOINTS.TENANT_SETTINGS) return Promise.resolve({timezone:"Europe/Moscow"});
      if (endpoint === API_ENDPOINTS.SITES) return Promise.resolve([{id:31, name:"Склад А"}]);
      if (endpoint.startsWith(`${API_ENDPOINTS.SHIFTS}?`)) {
        const site = new URL(endpoint).searchParams.get("site_id");
        return Promise.resolve({data: site === "31" ? [{id:101, status:"finished", site_name:"Склад А"}] : [], total:site === "31" ? 1 : 0});
      }
      return Promise.resolve([]);
    });
    render(<Shifts initialSiteFilter={{id:"31", name:"Склад А"}} />);
    expect(await screen.findByText("#101")).toBeInTheDocument();
    const firstRequests = mockApiGet.mock.calls.filter(([url]) => typeof url === "string" && url.startsWith(`${API_ENDPOINTS.SHIFTS}?`));
    expect(firstRequests.length).toBeGreaterThan(0);
    expect(firstRequests.every(([url]) => new URL(url).searchParams.get("site_id") === "31")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Сбросить фильтр по объекту" }));
    await waitFor(() => expect(mockApiGet.mock.calls.some(([url]) => typeof url === "string" && url.startsWith(`${API_ENDPOINTS.SHIFTS}?`) && !new URL(url).searchParams.has("site_id"))).toBe(true));
    expect(screen.queryByRole("button", { name: "Сбросить фильтр по объекту" })).toBeNull();
  });
});
