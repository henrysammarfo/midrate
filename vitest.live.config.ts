import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
// Real Solana mainnet and Jupiter, read-only (balances and dry runs). No keys, no signing, no money moves.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)), "server-only": fileURLToPath(new URL("./tests/server-only-stub.ts", import.meta.url)) } },
  test: { include: ["tests/live/*.live.test.ts"], testTimeout: 180_000, hookTimeout: 120_000, fileParallelism: false },
});
