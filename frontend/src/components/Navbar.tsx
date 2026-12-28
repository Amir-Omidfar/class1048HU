import { AppBar, Box, Button, Container, IconButton, Toolbar } from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import { SignedIn, SignedOut, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { useSite } from "../utils/site";

export default function Navbar({ onMenu }: { onMenu?: () => void }) {
  const { t, i18n } = useTranslation();
  const { canManage } = useSite();
  const next = i18n.language === "fa" ? "en" : "fa";

  return (
    <AppBar
      position="sticky"
      color="inherit"
      sx={{ bgcolor: "background.paper", borderBottom: 1, borderColor: "divider" }}
    >
      <Container maxWidth="lg" disableGutters>
        <Toolbar sx={{ py: 0.75, gap: { xs: 0.5, sm: 1.5 } }}>
          {onMenu && (
            <IconButton onClick={onMenu} aria-label={t("sections")} edge="start" sx={{ display: { md: "none" } }}>
              <MenuIcon />
            </IconButton>
          )}
          <Box
            component={Link}
            href="/"
            sx={{
              display: "flex",
              alignItems: "center",
              flexGrow: 1,
              minWidth: 0,
            }}
          >
            <Box component="img" src="/logo.svg" alt={t("title")} sx={{ height: { xs: 52, sm: 72 }, display: "block" }} />
          </Box>

          <Button onClick={() => i18n.changeLanguage(next)} lang={next} sx={{ minWidth: 0 }}>
            {next === "fa" ? "فارسی" : "English"}
          </Button>
          <SignedIn>
            {canManage && (
              <Button component={Link} href="/manage" sx={{ minWidth: 0 }}>
                {t("manage")}
              </Button>
            )}
            <UserButton />
          </SignedIn>
          <SignedOut>
            <Button component={Link} href="/sign-in" sx={{ minWidth: 0 }}>
              {t("login")}
            </Button>
            <Button
              component={Link}
              href="/sign-up"
              variant="contained"
              sx={{ display: { xs: "none", sm: "inline-flex" } }}
            >
              {t("register")}
            </Button>
          </SignedOut>
        </Toolbar>
      </Container>
    </AppBar>
  );
}
