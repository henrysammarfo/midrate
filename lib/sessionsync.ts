// Decides what to do when the wallet and the server session disagree. Pure; unit-tested.
export type SyncInput = { serverWallet: string | null; connected: boolean; connecting: boolean; connectedWallet: string | null; wasConnected: boolean };
export type SyncAction = "ok" | "logout-switched" | "logout-disconnected";
export function decideSync(i: SyncInput): SyncAction {
  if (!i.serverWallet) return "ok";
  if (i.connected && i.connectedWallet && i.connectedWallet !== i.serverWallet) return "logout-switched";
  if (!i.connected && !i.connecting && i.wasConnected) return "logout-disconnected";
  return "ok";
}
export const NOTICE = {
  switched: "You switched accounts in your wallet, so we signed you out. Sign in again with the account you want to use.",
  disconnected: "Your wallet disconnected, so we signed you out. Sign in again to continue.",
  expired: "Your session ended. Sign in again to continue.",
};
