/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true
}

// Browser tests only (see e2e/playwright.config.ts): signs in without Clerk. The backend still checks every token.
if (process.env.E2E === "1") {
  config.distDir = ".next-e2e"
  config.webpack = (webpack) => {
    webpack.resolve.alias["@clerk/nextjs$"] = require.resolve("./e2e/fakeClerk.tsx")
    return webpack
  }
}

module.exports = config
