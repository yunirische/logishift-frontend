import React, { useEffect, useRef } from "react";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  MapPinned,
  Minus,
  Phone,
  Truck,
} from "lucide-react";
import { getDemoEntryUrl, getProductionAppUrl } from "../config/demo";
import { getAttributionNavigationUrl } from "../lib/attribution";
import { getAttributionSessionNavigationUrl } from "../lib/demoRegistrationHandoff";
import { recordCurrentPublicFunnelEvent } from "../lib/demoFunnelEvents";
import { assignLocation } from "../services/navigation";
import { PUBLIC_TARIFFS } from "../config/tariffs";
import BrandLogo from "../components/BrandLogo";
import LegalLinks from "../components/LegalLinks";
import LandingShiftFlow from "../components/LandingShiftFlow";
import PageMetadata from "../components/PageMetadata";
import {
  SUPPORT_EMAIL,
  SUPPORT_EMAIL_HREF,
  SUPPORT_PHONE,
  SUPPORT_TELEGRAM_URL,
} from "../config/legal";

const LANDING_TITLE = "LogiShift — учёт и контроль смен транспорта и спецтехники";
const LANDING_META_DESCRIPTION =
  "LogiShift — учёт и контроль смен транспорта и спецтехники: техника, водители, объекты, фото, комментарии, история и журнал действий.";

const painPoints = [
  {
    text: "Смены остаются в таблицах и сообщениях.",
    icon: Phone,
  },
  {
    text: "Фото и накладные лежат отдельно.",
    icon: Truck,
  },
  {
    text: "Неясно, кто был на какой машине и объекте.",
    icon: MapPinned,
  },
  {
    text: "Информацию собирают, когда уже пора считать работу.",
    icon: Camera,
  },
];

const productCapabilities = [
  "учёт текущих и завершённых смен",
  "техника, водители и объекты",
  "фото и комментарии к сменам",
  "история и журнал действий",
  "роли пользователей и приглашения водителей",
  "ручное создание, завершение и отмена смен",
];

const faqItems = [
  {
    question: "Как водитель начинает смену?",
    answer:
      "Руководитель отправляет ссылку-приглашение. Водитель регистрируется с email и паролем, входит в сервис, выбирает технику и объект. Фото добавляет по требованиям объекта. Устанавливать приложение не нужно.",
  },
  {
    question: "Что видит диспетчер?",
    answer:
      "Диспетчер видит активные смены, водителя, технику, объект, время, фото и сохранённую историю работы.",
  },
  {
    question: "Нужно ли устанавливать приложение?",
    answer: "Нет. LogiShift работает в браузере на телефоне и компьютере.",
  },
  {
    question: "Можно ли сначала посмотреть сервис?",
    answer:
      "Да. Откройте демо, чтобы посмотреть основные сценарии работы, или зарегистрируйте компанию бесплатно.",
  },
];

const landingMeta = [
  {
    selector: 'meta[name="description"]',
    tagName: "meta" as const,
    attributes: {
      name: "description",
      content: LANDING_META_DESCRIPTION,
    },
  },
  {
    selector: 'link[rel="canonical"]',
    tagName: "link" as const,
    attributes: {
      rel: "canonical",
      href: "https://kontrolsmen.ru/",
    },
  },
  {
    selector: 'meta[property="og:type"]',
    tagName: "meta" as const,
    attributes: {
      property: "og:type",
      content: "website",
    },
  },
  {
    selector: 'meta[property="og:title"]',
    tagName: "meta" as const,
    attributes: {
      property: "og:title",
      content: LANDING_TITLE,
    },
  },
  {
    selector: 'meta[property="og:description"]',
    tagName: "meta" as const,
    attributes: {
      property: "og:description",
      content: LANDING_META_DESCRIPTION,
    },
  },
  {
    selector: 'meta[property="og:url"]',
    tagName: "meta" as const,
    attributes: {
      property: "og:url",
      content: "https://kontrolsmen.ru/",
    },
  },
  {
    selector: 'meta[name="twitter:card"]',
    tagName: "meta" as const,
    attributes: {
      name: "twitter:card",
      content: "summary",
    },
  },
];

const landingStructuredData = [
  {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "LogiShift",
        url: "https://kontrolsmen.ru/",
      },
      {
        "@type": "SoftwareApplication",
        name: "LogiShift",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        url: "https://kontrolsmen.ru/",
        description:
          "Сервис для учёта и контроля смен транспорта и спецтехники с объектами, фото, комментариями и историей смен.",
      },
    ],
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: {
        "@type": "Answer",
        text: answer,
      },
    })),
  },
];

export const landingMetadata = {
  title: LANDING_TITLE,
  meta: landingMeta,
  structuredData: landingStructuredData,
};

const loginUrl = getProductionAppUrl("/login");
const registerUrl = getProductionAppUrl("/register");
const demoUrl = getDemoEntryUrl();

const interceptNavigation = (event: React.MouseEvent<HTMLAnchorElement>) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
      event.ctrlKey || event.shiftKey || event.altKey) return false;
  event.preventDefault();
  return true;
};

const openLogin = (event: React.MouseEvent<HTMLAnchorElement>) => {
  if (!interceptNavigation(event)) return;
  window.location.href = getAttributionNavigationUrl(loginUrl);
};

const openRegister = (event: React.MouseEvent<HTMLAnchorElement>) => {
  if (!interceptNavigation(event)) return;
  const destination = getAttributionSessionNavigationUrl(registerUrl);
  void recordCurrentPublicFunnelEvent("landing_registration_clicked").catch(() => undefined);
  assignLocation(destination);
};

const openDemo = (event: React.MouseEvent<HTMLAnchorElement>) => {
  if (!interceptNavigation(event)) return;
  const destination = getAttributionSessionNavigationUrl(demoUrl);
  void recordCurrentPublicFunnelEvent("landing_demo_clicked").catch(() => undefined);
  assignLocation(destination);
};

const LandingView: React.FC<{ prerendered?: boolean }> = ({ prerendered = false }) => {
  const viewRecorded = useRef(false);
  useEffect(() => {
    if (viewRecorded.current) return;
    viewRecorded.current = true;
    void recordCurrentPublicFunnelEvent("landing_viewed").catch(() => undefined);
  }, []);
  return (
    <div className="min-h-screen bg-[#f7f9fc] text-slate-900">
      {!prerendered && <PageMetadata {...landingMetadata} />}
      <div className="relative overflow-hidden border-b border-slate-200 bg-[radial-gradient(circle_at_top_left,_rgba(119,194,255,0.28),_transparent_32%),linear-gradient(180deg,_#f7f9fc_0%,_#eef2f6_100%)]">
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(4,22,39,0.04)_1px,transparent_1px),linear-gradient(rgba(4,22,39,0.04)_1px,transparent_1px)] bg-[size:36px_36px]" />
        <div className="relative mx-auto flex max-w-7xl flex-col px-5 pb-7 pt-3 sm:px-6 sm:pb-12 sm:pt-5 lg:px-10 lg:pb-20">
          <header className="mb-3 flex items-center justify-between gap-4 sm:mb-10">
            <BrandLogo
              className="min-w-0"
              loading="eager"
              imageClassName="h-auto w-[11rem] max-w-full sm:w-[13.5rem]"
            />
            <div className="flex items-center gap-2 sm:gap-3">
              <a
                href={demoUrl}
                onClick={openDemo}
                className="hidden rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-[#041627] hover:text-[#041627] sm:inline-flex"
              >
                Открыть демо
              </a>
              <a
                href={loginUrl}
                onClick={openLogin}
                className="rounded-full bg-[#041627] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1a2b3c]"
              >
                Войти
              </a>
            </div>
          </header>

          <section className="grid gap-5 sm:gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(320px,0.95fr)] lg:items-center">
            <div className="max-w-3xl">
              <h1 className="max-w-4xl text-[26px] font-bold leading-tight tracking-tight text-[#041627] min-[360px]:text-[30px] sm:text-[40px] lg:text-5xl xl:text-[52px]">
                Учёт смен спецтехники
              </h1>
              <p className="mt-2 max-w-2xl text-base leading-5 text-slate-600 sm:mt-5 sm:text-lg sm:leading-8">
                Водитель отмечает смену с телефона. Часы работы, фото и накладные в одном месте.
              </p>
              <p className="mt-2 max-w-xl text-sm leading-5 text-slate-600 sm:text-base sm:leading-6">
                Для постоянных объектов и выездов по разным адресам.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:mt-7 sm:flex-row sm:gap-3">
                <a
                  href={registerUrl}
                  onClick={openRegister}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#006497] px-6 py-3 text-base font-semibold text-white shadow-lg shadow-[#006497]/20 transition-all hover:bg-[#004f79] sm:py-4"
                >
                  Начать бесплатно
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href={demoUrl}
                  onClick={openDemo}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[#041627] bg-white px-6 py-3 text-base font-semibold text-[#041627] transition-colors hover:bg-[#041627] hover:text-white sm:py-4"
                >
                  Посмотреть демо
                </a>
              </div>
              <div className="mt-2 space-y-1 text-sm leading-5 text-slate-600">
                <p>Бесплатно: 2 единицы техники, 2 водителя, 2 объекта. Без ограничения по времени.</p>
                <p>Работает в браузере. Установка не нужна.</p>
              </div>
              <a
                href={SUPPORT_TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#006497] underline underline-offset-4 hover:text-[#004f79] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Есть вопрос? Написать в Telegram
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            </div>

            <LandingShiftFlow />
          </section>
        </div>
      </div>

      <main className="mx-auto max-w-7xl px-5 pb-8 pt-6 sm:px-6 sm:pb-12 sm:pt-8 lg:px-10 lg:pb-20 lg:pt-10">
        <section>
          <div className="max-w-3xl">
            <div className="text-sm font-semibold uppercase tracking-[0.22em] text-[#006497]">
              Проблема знакома?
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#041627] sm:mt-3 sm:text-4xl">
              В конце недели снова разбираетесь, кто где работал?
            </h2>
          </div>
          <div className="mt-4 grid gap-2 sm:mt-8 sm:gap-4 md:grid-cols-2 xl:grid-cols-4">
            {painPoints.map(({ text, icon: Icon }) => (
              <div key={text} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:block sm:p-5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ff] text-[#006497] sm:h-12 sm:w-12">
                  <Icon className="h-4 w-4 sm:h-6 sm:w-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold leading-5 text-[#041627] sm:mt-4 sm:text-base sm:leading-6">{text}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:mt-5 sm:text-base sm:leading-7">
            LogiShift фиксирует это во время самой смены.
          </p>
        </section>

        <section
          aria-label="Специальные условия на старте"
          className="mt-8 rounded-2xl border border-[#77c2ff]/70 bg-[#eef8ff] p-4 shadow-sm sm:mt-10 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-5 lg:mt-14"
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-[#006497]">
              Специальные условия на старте
            </div>
            <h2 className="mt-2 text-lg font-semibold text-[#041627]">Начните с поддержкой команды LogiShift</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Поможем настроить технику, водителей и объекты, а также предоставим расширенный доступ на период знакомства с сервисом.
            </p>
          </div>
          <a
            href={SUPPORT_TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex shrink-0 items-center justify-center rounded-xl bg-[#006497] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#004f79] sm:mt-0"
          >
            Обсудить условия
          </a>
        </section>

        <section className="mt-10 grid gap-3 sm:mt-16 sm:gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
          <div>
            <div className="text-sm font-semibold uppercase tracking-[0.22em] text-[#006497]">
              Возможности
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#041627] sm:mt-3 sm:text-4xl">
              Всё нужное для контроля смен
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600 sm:mt-4 sm:text-base sm:leading-7">
              Смена фиксируется сразу. Диспетчер видит текущую картину, а руководитель может вернуться к истории и журналу действий позже.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 sm:gap-3">
            {productCapabilities.map((capability, index) => (
              <div key={capability} className="flex gap-3 border-b border-slate-200 py-3 last:border-b-0 sm:rounded-2xl sm:border sm:bg-white sm:p-5 sm:shadow-sm sm:last:border-b">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#27ae60] sm:h-5 sm:w-5" aria-hidden="true" />
                <div className={`text-sm leading-5 sm:text-base sm:font-semibold sm:leading-6 sm:text-[#041627] ${index < 3 ? "font-semibold text-[#041627]" : "text-slate-600"}`}>{capability}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10 sm:mt-16">
          <div className="max-w-3xl">
            <div className="text-sm font-semibold uppercase tracking-[0.22em] text-[#006497]">
              Тарифы и лимиты
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#041627] sm:mt-3 sm:text-4xl">
              Начните с бесплатного тарифа
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-600 sm:mt-4 sm:text-base sm:leading-7">
              Бесплатный тариф включает до 2 машин, 2 водителей и 2 объектов. Для растущего парка доступны тарифы с большими лимитами.
            </p>
          </div>
          <div className="mt-4 grid gap-3 sm:mt-8 sm:gap-4 md:grid-cols-2 xl:grid-cols-5">
            {PUBLIC_TARIFFS.map((tariff) => (
              <div
                key={tariff.code}
                className={`rounded-2xl border p-4 shadow-sm sm:p-5 ${
                  tariff.featured
                    ? "border-[#77c2ff] bg-[#eef8ff]"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="sm:min-h-[4.5rem]">
                  <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#006497]">
                    {tariff.name}
                  </div>
                  <div className="mt-2 text-2xl font-bold tracking-tight text-[#041627] sm:mt-3">
                    {tariff.priceLabel}
                  </div>
                  <div className={`mt-1 text-sm font-semibold text-slate-600 ${tariff.code === "free" || tariff.code === "individual" ? "" : "hidden sm:block"}`}>{tariff.meta}</div>
                </div>
                <ul className="mt-3 space-y-1.5 sm:mt-5 sm:space-y-2">
                  {tariff.details.map((detail) => (
                    <li key={detail} className="flex gap-2 text-sm leading-5 text-slate-600">
                      {tariff.code === "free" && detail === "Excel и фото ZIP не входят" ? (
                        <Minus className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#27ae60]" aria-hidden="true" />
                      )}
                      {detail}
                    </li>
                  ))}
                </ul>
                {tariff.code === "free" && (
                  <a
                    href={registerUrl}
                    onClick={openRegister}
                    className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#006497] px-3 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#004f79]"
                  >
                    Начать бесплатно
                  </a>
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-600 shadow-sm sm:p-5">
            Для крупного парка, отдельного внедрения или особых требований подготовим индивидуальные условия.
            {" "}Платный тариф можно подключить онлайн в кабинете. Если нужна помощь,{" "}
            <a href={SUPPORT_EMAIL_HREF} className="font-semibold text-[#006497] underline underline-offset-4">напишите нам</a>.
          </div>
        </section>

        <section className="mt-10 rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm sm:mt-16 sm:p-8 lg:p-10">
          <div className="max-w-3xl">
            <div className="text-sm font-semibold uppercase tracking-[0.22em] text-[#006497]">
              Частые вопросы
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#041627] sm:mt-3 sm:text-4xl">
              Что важно знать перед запуском
            </h2>
          </div>
          <dl className="mt-3 grid sm:mt-8 sm:gap-4 lg:grid-cols-2">
            {faqItems.map(({ question, answer }) => (
              <div
                key={question}
                className="border-b border-slate-200 py-3 last:border-b-0 sm:rounded-2xl sm:border sm:bg-[#f7f9fc] sm:p-5 sm:last:border-b"
              >
                <dt className="text-base font-semibold text-[#041627] sm:text-lg">{question}</dt>
                <dd className="mt-1 text-sm leading-5 text-slate-600 sm:mt-3 sm:leading-6">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-10 rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm sm:mt-16 sm:p-8 lg:p-10">
          <div className="grid gap-5 sm:gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <div className="text-sm font-semibold uppercase tracking-[0.22em] text-[#006497]">
                Следующий шаг
              </div>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#041627] sm:mt-3 sm:text-3xl">
                Попробуйте LogiShift в работе
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:mt-4 sm:text-base sm:leading-7">
                Откройте демо или зарегистрируйте компанию бесплатно, чтобы начать вести реальные смены.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <a
                href={registerUrl}
                onClick={openRegister}
                className="rounded-2xl bg-[#006497] px-6 py-4 text-base font-semibold text-white transition-colors hover:bg-[#004f79]"
              >
                Начать бесплатно
              </a>
              <a
                href={demoUrl}
                onClick={openDemo}
                className="rounded-2xl border border-[#041627] px-6 py-4 text-base font-semibold text-[#041627] transition-colors hover:bg-[#041627] hover:text-white"
              >
                Открыть демо
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-5 px-5 py-6 sm:gap-8 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:px-10">
          <div className="max-w-xl">
            <BrandLogo loading="lazy" imageClassName="h-auto w-[12rem] max-w-full" />
            <p className="mt-4 text-sm leading-6 text-slate-600">
              LogiShift помогает организациям и ИП вести учет смен, техники, объектов и рабочих записей в одном онлайн-сервисе.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-500">
              <a
                href={SUPPORT_EMAIL_HREF}
                className="inline-flex w-fit flex-none items-center justify-start transition-colors hover:text-[#041627]"
              >
                {SUPPORT_EMAIL}
              </a>
              <a
                href="tel:+73472163237"
                className="inline-flex w-fit flex-none items-center justify-start transition-colors hover:text-[#041627]"
              >
                {SUPPORT_PHONE}
              </a>
              <a
                href={SUPPORT_TELEGRAM_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex w-fit flex-none items-center justify-start transition-colors hover:text-[#041627]"
              >
                Написать в поддержку
              </a>
            </div>
          </div>
          <LegalLinks
            showSupport={false}
            showCookieSettings={prerendered ? true : undefined}
            className="lg:justify-self-end"
            supportClassName="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-500 lg:justify-end"
            linksClassName="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-500 lg:justify-end"
          />
        </div>
      </footer>
    </div>
  );
};

export default LandingView;
