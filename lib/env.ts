import "server-only";
// Server-only settings. Keys never leave the server and are never logged.
export const env = {
  databaseUrl: process.env.DATABASE_URL || "pglite:./data-local/pg",
  coingeckoKey: process.env.COINGECKO_DEMO_API_KEY || process.env.COINGECKO_API_KEY || "",
  jupiterKey: process.env.JUPITER_API_KEY || "",
  rpcUrl: process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
  sessionSecret: process.env.SESSION_SECRET || "",
  cronSecret: process.env.CRON_SECRET || "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  cgDailyCap: Number(process.env.COINGECKO_DAILY_CAP || 150),
};
