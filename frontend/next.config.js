/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  // One copy of the styling library on the server, or it names styles differently from the browser
  bundlePagesRouterDependencies: true,
  // Stops `next dev` from adding an AGENTS.md file to the project
  agentRules: false,
  experimental: { agentUpgrade: false }
}

// Browser tests only (see e2e/playwright.config.ts): signs in without Clerk. The backend still checks every token.
if (process.env.E2E === "1") {
  config.distDir = ".next-e2e"
  config.turbopack = { resolveAlias: { "@clerk/nextjs": "./e2e/fakeClerk.tsx" } }
}

// Stops a deploy that would leave visitors with a site that cannot load anything
if (process.env.VERCEL) {
  const missing = ["NEXT_PUBLIC_API_URL", "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"].filter((name) => !process.env[name])
  if (missing.length) throw new Error(`Add these in Vercel under Settings, Environment Variables: ${missing.join(", ")}`)
}

module.exports = config
