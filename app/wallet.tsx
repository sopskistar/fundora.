"use client";

import { useEffect, useState } from "react";
import { type Address } from "viem";
import { connectWallet, paymentError, provider } from "../lib/chain";

export function useWallet() {
  const [account, setAccount] = useState<Address>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const injected = provider();
    const accounts = (addresses: Address[]) => setAccount(addresses[0]);
    const disconnect = () => setAccount(undefined);
    const chainChanged = () => setAccount(undefined);
    injected?.on?.("accountsChanged", accounts);
    injected?.on?.("disconnect", disconnect);
    injected?.on?.("chainChanged", chainChanged);
    return () => {
      injected?.removeListener?.("accountsChanged", accounts);
      injected?.removeListener?.("disconnect", disconnect);
      injected?.removeListener?.("chainChanged", chainChanged);
    };
  }, []);

  async function connect() {
    setPending(true);
    setError("");
    try {
      const session = await connectWallet();
      setAccount(session.account);
      return session;
    } catch (failure) {
      setError(paymentError(failure));
      return undefined;
    } finally {
      setPending(false);
    }
  }

  return { account, connect, pending, error };
}

export function WalletButton({ wallet }: { wallet: ReturnType<typeof useWallet> }) {
  return <div>
    <button type="button" className="button secondary" onClick={wallet.connect} disabled={wallet.pending}>
      {wallet.pending ? "Waiting for wallet…" : wallet.account ? `Wallet ${wallet.account.slice(0, 6)}…${wallet.account.slice(-4)}` : "Connect wallet"}
    </button>
    {wallet.error && <p className="error" role="alert">{wallet.error}</p>}
  </div>;
}
