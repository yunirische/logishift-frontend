import { getDemoEntryUrl, getProductionAppUrl } from "../config/demo";
import { getMarketingPath, getMarketingUrl, marketingPages, type MarketingPage } from "../config/marketingPages";
import { demoExamples } from "../lib/demoExamples";
import BrandLogo from "../components/BrandLogo";
import LegalLinks from "../components/LegalLinks";
import { MarketingLink, useMarketingPageView } from "../components/MarketingLink";
import PageMetadata from "../components/PageMetadata";

export function getMarketingMetadata(page: MarketingPage) {
  return {
    title: `${page.title} — LogiShift`,
    meta: [
      { selector: 'meta[name="description"]', tagName: "meta" as const, attributes: { name: "description", content: page.description } },
      { selector: 'link[rel="canonical"]', tagName: "link" as const, attributes: { rel: "canonical", href: getMarketingUrl(page) } },
    ],
    structuredData: [],
  };
}

export function MarketingTopics({ current }: { current?: MarketingPage }) {
  return (
    <nav aria-label="Возможности LogiShift" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-[#006497]">
      {marketingPages.filter(page => page !== current).map(page => (
        <MarketingLink key={page.slug} href={getMarketingPath(page)} className="underline underline-offset-4 hover:text-[#041627]">
          {page.linkLabel}
        </MarketingLink>
      ))}
    </nav>
  );
}

export default function MarketingPageView({ page, prerendered = false }: { page: MarketingPage; prerendered?: boolean }) {
  useMarketingPageView();
  return (
    <div className="min-h-screen bg-[#f7f9fc] text-slate-900">
      {!prerendered && <PageMetadata {...getMarketingMetadata(page)} />}
      <div className="border-b border-slate-200 bg-[radial-gradient(circle_at_top_left,_rgba(119,194,255,0.28),_transparent_32%),linear-gradient(180deg,_#f7f9fc_0%,_#eef2f6_100%)]">
        <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 pt-4 sm:px-8 sm:pt-6">
          <MarketingLink href="/" aria-label="LogiShift — главная"><BrandLogo imageClassName="h-auto w-[10rem] sm:w-[13.5rem]" /></MarketingLink>
          <MarketingLink href={getProductionAppUrl("/login")} action="login" className="rounded-full bg-[#041627] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1a2b3c]">Войти</MarketingLink>
        </header>
        <div className="mx-auto max-w-5xl px-5 pb-7 pt-5 sm:px-8 sm:pb-12 sm:pt-12">
          <h1 className="max-w-3xl text-[26px] font-bold leading-tight tracking-tight text-[#041627] sm:text-5xl">{page.title}</h1>
          <p className="mt-3 max-w-2xl text-base leading-6 text-slate-700 sm:text-lg sm:leading-relaxed">{page.intro}</p>
          <div className="mt-4 flex flex-wrap gap-2 sm:mt-5 sm:gap-3">
            <MarketingLink href={getProductionAppUrl("/register")} action="registration" className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-[#006497] px-5 font-semibold text-white hover:bg-[#004f79]">Начать бесплатно</MarketingLink>
            <MarketingLink href={getDemoEntryUrl()} action="demo" className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-[#041627] bg-white px-5 font-semibold text-[#041627] hover:bg-slate-100">Посмотреть демо</MarketingLink>
          </div>
        </div>
      </div>
      <main className="mx-auto max-w-5xl space-y-6 px-5 py-7 sm:px-8 sm:py-10">
        <div className="grid gap-3 md:grid-cols-3">
          {page.steps.map(step => (
            <section key={step.title} className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="font-bold text-[#041627]">{step.title}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-700">{step.text}</p>
            </section>
          ))}
        </div>
        {"resource" in page && (page.resource === "xlsx" ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-bold text-[#041627]">Пример отчёта Excel</h2>
            <p className="mt-2 text-sm text-slate-700">Готовый демонстрационный отчёт с вымышленными данными.</p>
            <a href="/demo-samples/LogiShift_primer_otcheta.xlsx" download className="mt-3 inline-block font-semibold text-[#006497] underline">Скачать пример Excel</a>
          </section>
        ) : (
          <figure className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-[12rem_1fr]">
            <img src="/demo-samples/snow.webp" alt={demoExamples.snow.caption} width="192" height="128" className="h-32 w-full rounded-lg object-cover" />
            <figcaption className="self-center text-sm leading-6 text-slate-700">
              <strong className="block text-[#041627]">В демо выберите «{demoExamples.snow.label}»</strong>
              {demoExamples.snow.truck}. Пройдите смену и добавьте образец фото «{demoExamples.snow.caption}».
            </figcaption>
          </figure>
        ))}
      </main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-5 py-6 sm:px-8">
          <MarketingTopics current={page} />
          <LegalLinks showSupport={false} showCookieSettings={prerendered ? true : undefined}
            linksClassName="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-500" />
        </div>
      </footer>
    </div>
  );
}
