const locale = (lang: string) => (lang === "fa" ? "fa-IR" : "en-US");

/** Persian gets Persian digits and the Solar Hijri calendar. */
export const formatDate = (iso: string, lang: string, withTime = false) =>
  new Intl.DateTimeFormat(locale(lang), {
    dateStyle: "long",
    ...(withTime && { timeStyle: "short" }),
  }).format(new Date(iso));

export const formatNumber = (n: number, lang: string) => n.toLocaleString(locale(lang));

export const textDir = (lang: string) => (lang === "fa" ? "rtl" : "ltr");
