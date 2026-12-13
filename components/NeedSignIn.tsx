"use client";
import { useAuth } from "./Providers";
export default function NeedSignIn({ what }: { what: string }) {
  const { signIn, busy, error } = useAuth();
  return (
    <div className="surface panel need">
      <p className="lead-sm">Sign in with your Solana wallet to see {what}. Your account lives on our server, so it follows you to any device. Signing in never moves money.</p>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => signIn()}>{busy ? <><i className="spinner" />Check your wallet</> : "Sign in with wallet"}</button>
      {error ? <p className="error-line">{error}</p> : null}
    </div>
  );
}
