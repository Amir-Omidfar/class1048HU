const LIVE_SETTINGS = [
  "DATABASE_URL",
  "SITE_URL",
  "CLERK_SECRET_KEY",
  "CLERK_PUBLISHABLE_KEY",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
];

export const isLive = () => process.env.NODE_ENV === "production";

/** Stops a deploy with a missing setting before it replaces the version that is running. */
export function checkSettings() {
  const missing = LIVE_SETTINGS.filter((name) => !process.env[name]);
  if (!isLive() || !missing.length) return;
  console.error(`These settings are missing: ${missing.join(", ")}`);
  process.exit(1);
}

/** The addresses of the site, from SITE_URL (separated by commas). Undefined allows any, for development. */
export function siteOrigins() {
  const urls = (process.env.SITE_URL || "").split(",").map((url) => url.trim()).filter(Boolean);
  return urls.length ? urls.map((url) => new URL(url).origin) : undefined;
}
