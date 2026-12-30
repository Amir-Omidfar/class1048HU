import type { TFunction } from "i18next";

const locale = (lang: string) => (lang === "fa" ? "fa-IR" : "en-US");

/** Persian gets Persian digits and the Solar Hijri calendar. */
export const formatDate = (iso: string, lang: string, withTime = false) =>
  new Intl.DateTimeFormat(locale(lang), {
    dateStyle: "long",
    ...(withTime && { timeStyle: "short" }),
  }).format(new Date(iso));

export const formatNumber = (n: number, lang: string) => n.toLocaleString(locale(lang));

export const formatSize = (bytes: number, t: TFunction, lang: string) =>
  t("megabytes", { size: formatNumber(Math.max(0.1, Math.round((bytes / 1024 ** 2) * 10) / 10), lang) });

export const textDir = (lang: string) => (lang === "fa" ? "rtl" : "ltr");

/**
 * The direction most of a text is written in, so a Persian sentence that starts
 * with an English word is still right-to-left. Undefined when there are no letters.
 */
export function mainDirection(text: string): "ltr" | "rtl" | undefined {
  const rtl = text.match(/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/g)?.length ?? 0;
  const ltr = text.match(/[A-Za-z\u00C0-\u024F]/g)?.length ?? 0;
  if (rtl === ltr) return undefined;
  return rtl > ltr ? "rtl" : "ltr";
}
