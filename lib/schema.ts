import { pgTable, text, integer, bigint, timestamp, jsonb, doublePrecision, serial, primaryKey, uniqueIndex } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  wallet: text("wallet").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const nonces = pgTable("nonces", {
  nonce: text("nonce").primaryKey(),
  wallet: text("wallet").notNull(),
  message: text("message").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});
export const pairs = pgTable("pairs", {
  code: text("code").primaryKey(),
  mint: text("mint").notNull(),
  decimals: integer("decimals"),
  issuer: text("issuer").notNull(),
  mainPool: text("main_pool"),
  active: integer("active").notNull().default(1),
});
export const fairRates = pgTable("fair_rates", {
  id: serial("id").primaryKey(),
  code: text("code").notNull(),
  rate: doublePrecision("rate").notNull(),
  source: text("source").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
});
export const quotes = pgTable("quotes", {
  id: text("id").primaryKey(),
  pair: text("pair").notNull(),
  sizeUsd: doublePrecision("size_usd").notNull(),
  outAmount: doublePrecision("out_amount").notNull(),
  priceImpact: doublePrecision("price_impact"),
  routeLabel: text("route_label"),
  fairOut: doublePrecision("fair_out"),
  raw: jsonb("raw").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
});
export const pegCandles = pgTable("peg_candles", {
  pool: text("pool").notNull(),
  ts: bigint("ts", { mode: "number" }).notNull(),
  open: doublePrecision("open").notNull(),
  high: doublePrecision("high").notNull(),
  low: doublePrecision("low").notNull(),
  close: doublePrecision("close").notNull(),
  volume: doublePrecision("volume").notNull(),
}, (t) => [primaryKey({ columns: [t.pool, t.ts] })]);
export const alerts = pgTable("alerts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  pair: text("pair").notNull(),
  thresholdBps: integer("threshold_bps").notNull(),
  sizeUsd: doublePrecision("size_usd").notNull().default(500),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  lastHitAt: timestamp("last_hit_at", { withTimezone: true }),
  lastLossBps: doublePrecision("last_loss_bps"),
  seenAt: timestamp("seen_at", { withTimezone: true }),
});
export const swaps = pgTable("swaps", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  pair: text("pair").notNull(),
  inAmount: doublePrecision("in_amount").notNull(),
  quotedOut: doublePrecision("quoted_out").notNull(),
  fairOut: doublePrecision("fair_out").notNull(),
  actualOut: doublePrecision("actual_out").notNull(),
  signature: text("signature").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("swaps_signature_uq").on(t.signature)]);
export const cache = pgTable("cache", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
});
export const apiBudget = pgTable("api_budget", {
  day: text("day").notNull(),
  source: text("source").notNull(),
  calls: integer("calls").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.day, t.source] })]);

/** One row per swap the user tried: tracked by signature so a swap that lands while the page is closed is still recorded once. */
export const swapAttempts = pgTable("swap_attempts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  quoteId: text("quote_id").notNull(),
  pair: text("pair").notNull(),
  inAmount: doublePrecision("in_amount").notNull(),
  quotedOut: doublePrecision("quoted_out").notNull(),
  fairOut: doublePrecision("fair_out").notNull(),
  msgHash: text("msg_hash").notNull(),
  signature: text("signature"),
  status: text("status").notNull().default("built"), // built, signed, sent, confirmed, failed, expired
  message: text("message"),
  lastValidBlockHeight: bigint("last_valid_block_height", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
