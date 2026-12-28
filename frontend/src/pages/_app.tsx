import type { AppProps } from "next/app";
import { ThemeProvider, CssBaseline, createTheme } from "@mui/material";
import "../i18n/config";
import { ClerkProvider } from "@clerk/nextjs";
import { SiteProvider } from "../utils/site";

const theme = createTheme({
  palette: {
    mode: "light",
  },
});
const clerkPubKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY!;

export default function MyApp({ Component, pageProps }: AppProps) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ClerkProvider publishableKey={clerkPubKey}>
        <SiteProvider>
          <Component {...pageProps} />
        </SiteProvider>
      </ClerkProvider>
    </ThemeProvider>
  );
}
