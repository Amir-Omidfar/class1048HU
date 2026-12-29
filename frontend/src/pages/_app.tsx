import type { AppProps } from "next/app";
import { useEffect, useMemo } from "react";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { AppCacheProvider, createEmotionCache } from "@mui/material-nextjs/v16-pagesRouter";
import rtlPlugin from "@mui/stylis-plugin-rtl";
import { prefixer } from "stylis";
import { ClerkProvider } from "@clerk/nextjs";
import { useTranslation } from "react-i18next";
import "@fontsource-variable/vazirmatn";
import "../i18n/config";
import { colors, makeTheme } from "../theme";
import { SiteProvider } from "../utils/site";
import { textDir } from "../utils/format";

const clerkPubKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY!;
const LANG_KEY = "lang";

// Mirrors every left/right style when the page is in Persian
const rtlCache = createEmotionCache({ key: "mui-rtl", stylisPlugins: [prefixer, rtlPlugin] });

export default function MyApp(props: AppProps) {
  const { Component, pageProps } = props;
  const { i18n } = useTranslation();
  const dir = textDir(i18n.language);
  const theme = useMemo(() => makeTheme(dir), [dir]);

  // Pages are rendered in English on the server, so the saved choice is applied after loading
  useEffect(() => {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "fa") i18n.changeLanguage(saved);
    const remember = (lang: string) => localStorage.setItem(LANG_KEY, lang);
    i18n.on("languageChanged", remember);
    return () => i18n.off("languageChanged", remember);
  }, [i18n]);

  useEffect(() => {
    document.documentElement.lang = i18n.language;
    document.documentElement.dir = dir;
  }, [i18n.language, dir]);

  return (
    <AppCacheProvider {...props} emotionCache={dir === "rtl" ? rtlCache : undefined}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <ClerkProvider
          publishableKey={clerkPubKey}
          appearance={{ variables: { colorPrimary: colors.navy, fontFamily: "inherit" } }}
        >
          <SiteProvider>
            <Component {...pageProps} />
          </SiteProvider>
        </ClerkProvider>
      </ThemeProvider>
    </AppCacheProvider>
  );
}
