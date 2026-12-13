import type { Config } from "@netlify/functions";
// Every 10 minutes: check every saved alert against the cached cost curve. Results show in the app on next visit.
export default async () => {
  await fetch(process.env.URL + "/api/cron/refresh?job=alerts", { method: "POST", headers: { authorization: "Bearer " + process.env.CRON_SECRET } });
};
export const config: Config = { schedule: "*/10 * * * *" };
