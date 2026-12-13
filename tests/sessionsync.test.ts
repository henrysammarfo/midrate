import { describe, it, expect } from "vitest";
import { decideSync, NOTICE } from "../lib/sessionsync";
const base = { serverWallet: "AAA", connected: true, connecting: false, connectedWallet: "AAA", wasConnected: true };
describe("wallet and session agree", () => {
  it("same wallet connected: nothing to do", () => { expect(decideSync(base)).toBe("ok"); });
  it("switching account in Phantom drops the old session", () => { expect(decideSync({ ...base, connectedWallet: "BBB" })).toBe("logout-switched"); });
  it("disconnecting after being connected logs out", () => { expect(decideSync({ ...base, connected: false, connectedWallet: null })).toBe("logout-disconnected"); });
  it("page load before the wallet reconnects does not log out", () => {
    expect(decideSync({ ...base, connected: false, connectedWallet: null, wasConnected: false })).toBe("ok");
    expect(decideSync({ ...base, connected: false, connecting: true, connectedWallet: null })).toBe("ok");
  });
  it("signed out: never acts", () => { expect(decideSync({ ...base, serverWallet: null, connectedWallet: "BBB" })).toBe("ok"); });
  it("notices read as plain sentences", () => { for (const n of Object.values(NOTICE)) expect(n).toMatch(/Sign in again/); });
});
