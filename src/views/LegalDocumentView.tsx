import React, { useEffect } from "react";
import BrandLogo from "../components/BrandLogo";
import LegalLinks from "../components/LegalLinks";
import PageMetadata from "../components/PageMetadata";
import { getProductionAppUrl, isMarketingHostname } from "../config/demo";
import {
  getLegalDocument,
  getLegalRevisionHref,
  LEGAL_DOCUMENT_VERSION,
  LEGAL_REVISION_LABEL,
  LegalDocumentKey,
  SUPPORT_EMAIL,
  SUPPORT_EMAIL_HREF,
  SUPPORT_PHONE,
} from "../config/legal";

const LEGAL_META: Record<
  LegalDocumentKey,
  {
    description: string;
    canonicalPath: string;
  }
> = {
  offer: {
    description:
      "Публичная оферта и пользовательское соглашение LogiShift для сервиса контроля смен водителей и спецтехники.",
    canonicalPath: "/offer",
  },
  privacy: {
    description:
      "Политика обработки персональных данных LogiShift для публичного сайта и сервиса контроля смен.",
    canonicalPath: "/privacy",
  },
  "payment-and-refund": {
    description:
      "Публичные условия оплаты и возврата LogiShift для доступа к сервису контроля смен.",
    canonicalPath: "/payment-and-refund",
  },
  contacts: {
    description:
      "Контакты и реквизиты LogiShift для обращений по подключению, поддержке и документам.",
    canonicalPath: "/contacts",
  },
  "personal-data-consent": {
    description:
      "Согласие на обработку персональных данных при регистрации и использовании сервиса LogiShift.",
    canonicalPath: "/personal-data-consent",
  },
};

type LegalDocumentViewProps = {
  documentKey: LegalDocumentKey;
  version?: string;
};

const renderInlineLinks = (text: string) => {
  const parts = text.split(
    /(support@kontrolsmen\.ru|\+7 347 216-32-37|https:\/\/kontrolsmen\.ru|https:\/\/app\.kontrolsmen\.ru|https:\/\/api\.kontrolsmen\.ru)/
  );

  return parts.map((part, index) => {
    if (part === SUPPORT_EMAIL) {
      return (
        <a key={`${part}-${index}`} href={SUPPORT_EMAIL_HREF} className="text-[#006497] hover:text-[#004f79]">
          {part}
        </a>
      );
    }

    if (
      part === "https://kontrolsmen.ru" ||
      part === "https://app.kontrolsmen.ru" ||
      part === "https://api.kontrolsmen.ru"
    ) {
      return (
        <a
          key={`${part}-${index}`}
          href={part}
          target="_blank"
          rel="noreferrer"
          className="text-[#006497] hover:text-[#004f79]"
        >
          {part}
        </a>
      );
    }

    if (part === SUPPORT_PHONE) {
      return (
        <a key={`${part}-${index}`} href="tel:+73472163237" className="text-[#006497] hover:text-[#004f79]">
          {part}
        </a>
      );
    }

    return <React.Fragment key={`${part}-${index}`}>{part}</React.Fragment>;
  });
};

const LegalDocumentView: React.FC<LegalDocumentViewProps> = ({ documentKey, version }) => {
  const legalDocument = getLegalDocument(documentKey, version);
  const legalMeta = LEGAL_META[documentKey];

  useEffect(() => {
    const previousTitle = window.document.title;
    window.document.title = legalDocument?.pageTitle ?? "Редакция документа недоступна";

    return () => {
      window.document.title = previousTitle;
    };
  }, [legalDocument?.pageTitle]);

  if (!legalDocument) {
    return <main role="alert">Эта редакция документа недоступна. Обновите страницу формы.</main>;
  }

  const revisionHref = (key: "offer" | "payment-and-refund", revision: string) => {
    const path = getLegalRevisionHref(key, revision);
    return isMarketingHostname(window.location.hostname) ? getProductionAppUrl(path) : path;
  };
  const pairedKey = documentKey === "offer" ? "payment-and-refund" : "offer";
  const pairedVersion = version?.startsWith(`${documentKey}-cv2-1@`)
    ? version.replace(documentKey, pairedKey)
    : version;

  return (
    <div className="min-h-screen bg-[#f7f9fc] text-slate-900">
      <PageMetadata
        title={legalDocument.pageTitle}
        meta={[
          {
            selector: 'meta[name="description"]',
            tagName: "meta",
            attributes: {
              name: "description",
              content: legalMeta.description,
            },
          },
          {
            selector: 'meta[name="robots"]',
            tagName: "meta",
            attributes: {
              name: "robots",
              content: "noindex,follow",
            },
          },
          {
            selector: 'link[rel="canonical"]',
            tagName: "link",
            attributes: {
              rel: "canonical",
              href: `https://kontrolsmen.ru${legalMeta.canonicalPath}`,
            },
          },
        ]}
      />
      <div className="border-b border-slate-200 bg-[radial-gradient(circle_at_top_left,_rgba(119,194,255,0.22),_transparent_36%),linear-gradient(180deg,_#f7f9fc_0%,_#eef2f6_100%)]">
        <div className="mx-auto flex max-w-5xl flex-col gap-8 px-5 py-6 sm:px-6 lg:px-10">
          <header className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <a href="/" className="inline-flex max-w-full">
                <BrandLogo className="min-w-0" imageClassName="h-auto w-[12rem] max-w-full sm:w-[13.5rem]" />
              </a>
              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.22em] text-[#006497]">
                {legalDocument.revisionLabel ?? LEGAL_REVISION_LABEL}
              </p>
              <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-tight text-[#041627] sm:text-4xl">
                {legalDocument.title}
              </h1>
            </div>
            <div className="flex gap-3">
              <a
                href="/"
                className="inline-flex items-center justify-center rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-[#041627] hover:text-[#041627]"
              >
                На главную
              </a>
              <a
                href="/login"
                className="inline-flex items-center justify-center rounded-full bg-[#041627] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1a2b3c]"
              >
                Войти
              </a>
            </div>
          </header>

          {legalDocument.intro && (
            <div className="max-w-3xl space-y-4 text-base leading-7 text-slate-600">
              {legalDocument.intro.map((paragraph) => (
                <p key={paragraph}>{renderInlineLinks(paragraph)}</p>
              ))}
            </div>
          )}
        </div>
      </div>

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-6 lg:px-10 lg:py-14">
        <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm sm:p-8 lg:p-10">
          <div className="space-y-8">
            {legalDocument.sections.map((section) => (
              <section key={section.title}>
                <h2 className="text-xl font-semibold tracking-tight text-[#041627] sm:text-2xl">
                  {section.title}
                </h2>
                {section.paragraphs && (
                  <div className="mt-4 space-y-4 text-sm leading-7 text-slate-600 sm:text-base">
                    {section.paragraphs.map((paragraph) => (
                      <p key={paragraph}>{renderInlineLinks(paragraph)}</p>
                    ))}
                  </div>
                )}
                {section.bullets && (
                  <ul className="mt-4 space-y-3 text-sm leading-7 text-slate-600 sm:text-base">
                    {section.bullets.map((item) => (
                      <li key={item} className="flex gap-3">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#006497]" />
                        <span>{renderInlineLinks(item)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-5 py-8 sm:px-6 lg:px-10">
          {(documentKey === "offer" || documentKey === "payment-and-refund") && (
            <div className="mb-4 flex flex-wrap gap-4 text-sm">
              <a href={pairedVersion ? revisionHref(pairedKey, pairedVersion) : `/${pairedKey}`}>
                {pairedKey === "offer" ? "Оферта этой редакции" : "Оплата и возврат этой редакции"}
              </a>
              <a href={revisionHref(documentKey, LEGAL_DOCUMENT_VERSION)}>
                Архив от 25.06.2026
              </a>
            </div>
          )}
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
};

export default LegalDocumentView;
