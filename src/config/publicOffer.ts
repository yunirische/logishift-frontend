import { PUBLIC_TARIFFS } from "./tariffs";

export const publicTrialEnabled = import.meta.env.VITE_COMMERCIAL_V2_TRIAL_ENABLED === "true";

export const trialHeadline = "30 дней бесплатно. Все возможности сервиса в пределах тарифа „Компания“. Затем от 1 490 ₽ в месяц.";
export const trialLimits = "До 20 машин, 50 водителей и 30 объектов. Без карты и автосписаний.";
export const trialDuration = "Пробный период длится 30 суток (720 часов) с момента создания новой компании. Оплата открывается после его окончания.";
export const trialExports = "Администратор и прораб могут выгружать Excel и фото в ZIP во время пробного периода и на всех трёх платных тарифах.";
export const expiredAccess = "После окончания пробного или оплаченного периода доступны вход, просмотр истории, аналитика и выгрузка накопленных данных в рамках роли. Можно завершить свою открытую смену с обязательными полями и фото. Новые смены и изменения справочников доступны после оплаты с учётом лимитов тарифа.";

const trialPrices: Record<string, number> = { start: 1490, business: 2990, company: 4990 };

export const publicOfferTariffs = publicTrialEnabled ? PUBLIC_TARIFFS.map((plan) => {
  if (plan.code === "free") {
    return {
      ...plan,
      code: "trial",
      name: "Пробный период",
      priceLabel: "0 ₽",
      meta: "30 суток",
      details: [...PUBLIC_TARIFFS.find(({ code }) => code === "company")!.details.slice(0, 3),
        "Без карты и автосписаний", "Excel и фото ZIP входят"],
    };
  }
  const priceMonthly = trialPrices[plan.code];
  return priceMonthly === undefined ? plan : {
    ...plan,
    priceMonthly,
    priceLabel: `${String(priceMonthly).replace(/(\d)(\d{3})$/, "$1 $2")} ₽/мес`,
  };
}) : PUBLIC_TARIFFS;
