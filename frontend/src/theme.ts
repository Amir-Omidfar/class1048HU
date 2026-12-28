import { createTheme } from "@mui/material";

const font = '"Vazirmatn Variable", Tahoma, Arial, sans-serif';

export const colors = {
  // From the Hadi Virtual University logo
  navy: "#06263F",
  red: "#991B22",
  sky: "#B9CFE0", // light accent on navy
};

// Eight-point stars (two overlaid squares), echoing the logo
const star = `<svg xmlns='http://www.w3.org/2000/svg' width='56' height='56'><g fill='none' stroke='${colors.sky}' stroke-opacity='.16'><rect x='16' y='16' width='24' height='24'/><rect x='16' y='16' width='24' height='24' transform='rotate(45 28 28)'/><path d='M28 0v11M28 45v11M0 28h11M45 28h11'/></g></svg>`;
export const tilePattern = `url("data:image/svg+xml,${encodeURIComponent(star)}")`;

export const makeTheme = (direction: "ltr" | "rtl") =>
  createTheme({
    direction,
    palette: {
      primary: { main: "#0F4470", light: "#E8F0F6" },
      secondary: { main: colors.red },
      error: { main: colors.red },
      background: { default: "#F4F6F8", paper: "#FFFFFF" },
      text: { primary: colors.navy, secondary: "#52616E" },
      divider: "#DBE2E8",
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: font,
      h4: { fontWeight: 750, lineHeight: 1.35 },
      h5: { fontWeight: 700, lineHeight: 1.4 },
      h6: { fontWeight: 700, lineHeight: 1.5 },
      body1: { lineHeight: 1.85 },
      button: { textTransform: "none", fontWeight: 600 },
    },
    components: {
      MuiButton: { defaultProps: { disableElevation: true } },
      MuiPaper: { defaultProps: { elevation: 0 } },
      MuiCard: { defaultProps: { variant: "outlined" } },
      MuiTextField: { defaultProps: { size: "small" } },
    },
  });
