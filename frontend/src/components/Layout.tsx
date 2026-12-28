import { ReactNode, useState } from "react";
import Head from "next/head";
import { Box, Container, Drawer, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import Navbar from "./Navbar";
import SectionNav from "./SectionNav";
import { colors, tilePattern } from "../theme";

interface Props {
  /** Shown in the banner and the browser tab. */
  title?: string;
  /** Small text above the title, such as the parent section. */
  eyebrow?: ReactNode;
  /** Shown at the end of the banner. */
  action?: ReactNode;
  /** Section highlighted in the sidebar; null hides the sidebar. */
  activeSection?: number | "all" | "none" | null;
  children: ReactNode;
}

export default function Layout({ title, eyebrow, action, activeSection = "none", children }: Props) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const hasNav = activeSection !== null;

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Head>
        <title>{title ? `${title} | ${t("title")}` : t("title")}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Navbar onMenu={hasNav ? () => setMenuOpen(true) : undefined} />

      {title && (
        <Box component="header" sx={{ bgcolor: colors.navy, backgroundImage: tilePattern, color: "#fff", borderBottom: `4px solid ${colors.red}` }}>
          <Container
            maxWidth="lg"
            sx={{
              py: { xs: 3, md: 4.5 },
              display: "flex",
              flexWrap: "wrap",
              alignItems: "end",
              justifyContent: "space-between",
              gap: 2,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              {eyebrow && <Typography sx={{ color: colors.sky, fontWeight: 600 }}>{eyebrow}</Typography>}
              <Typography variant="h4" component="h1" dir="auto" sx={{ overflowWrap: "anywhere" }}>
                {title}
              </Typography>
            </Box>
            {action}
          </Container>
        </Box>
      )}

      <Container
        maxWidth="lg"
        sx={{ flexGrow: 1, py: { xs: 2.5, md: 4 }, display: "flex", gap: 4, alignItems: "flex-start" }}
      >
        {hasNav && (
          <>
            <Box sx={{ width: 230, flexShrink: 0, position: "sticky", top: 108, display: { xs: "none", md: "block" } }}>
              <SectionNav active={activeSection} />
            </Box>
            <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} sx={{ display: { md: "none" } }}>
              <Box sx={{ width: 270, p: 1.5 }} onClick={() => setMenuOpen(false)}>
                <SectionNav active={activeSection} />
              </Box>
            </Drawer>
          </>
        )}
        <Box component="main" sx={{ flexGrow: 1, minWidth: 0 }}>
          {children}
        </Box>
      </Container>
    </Box>
  );
}
