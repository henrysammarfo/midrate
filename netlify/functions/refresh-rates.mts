import type { Config } from "@netlify/functions";
// Every 15 minutes: warm fair rates, curves and peg data (each source still keeps its own cache time).
export default async () => {
  await fetch(process.env.URL + "/api/cron/refresh?job=rates", { method: "POST", headers: { authorization: "Bearer " + process.env.CRON_SECRET } });
};
export const config: Config = { schedule: "*/15 * * * *" };
