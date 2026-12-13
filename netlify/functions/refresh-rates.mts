import type { Config } from "@netlify/functions";
// Every 10 minutes (offset 5 from the alerts job): rebuild the two oldest cost curves (about 13 s of Jupiter quotes each).
// The route skips this work when nobody has visited for 6 hours, to save hosting compute.
export default async () => {
  await fetch(process.env.URL + "/api/cron/refresh?job=rates", { method: "POST", headers: { authorization: "Bearer " + process.env.CRON_SECRET } });
};
export const config: Config = { schedule: "5-59/10 * * * *" };
