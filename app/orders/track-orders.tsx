"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { paymentError, publicClient, readDeployment, same, statuses, vault, vaultAbi } from "../../lib/chain";
import { useWallet, WalletButton } from "../wallet";

export function TrackOrders() {
  const wallet = useWallet();
  const router = useRouter();
  const [id, setId] = useState("");
  const [orders, setOrders] = useState<Array<{ id: string; service: string; status: number }>>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function track(event: FormEvent) {
    event.preventDefault();
    if (/^[1-9]\d{0,77}$/.test(id.trim())) router.push(`/order/${id.trim()}`);
    else setError("Enter the order number from your shared order link.");
  }

  async function load() {
    if (pending) return;
    setPending(true);
    setError("");
    setOrders(undefined);
    try {
      const session = await wallet.connect();
      if (!session) return;
      const { address } = await readDeployment();
      const count = await publicClient.readContract({ address, abi: vaultAbi, functionName: "orderCount" });
      const pageSize = Number(count < 30n ? count : 30n);
      const latest = await Promise.all(Array.from({ length: pageSize }, async (_, offset) => {
        const id = count - BigInt(offset);
        const order = await publicClient.readContract({ address, abi: vaultAbi, functionName: "getOrder", args: [id] });
        return { id: id.toString(), order };
      }));
      setOrders(latest.filter(({ order }) => same(session.account, order.merchant) || same(session.account, order.terms.customer))
        .map(({ id, order }) => ({ id, service: order.terms.service, status: order.status })));
    } catch (failure) { setError(paymentError(failure)); }
    finally { setPending(false); }
  }

  return <section className="wrap section narrow">
    <div className="page-intro"><h1>Track an order.</h1><p>Open a shared order link or look it up by its number.</p></div>
    <div className="order-box">
      <form className="field-list" onSubmit={track}>
        <label>Order number<input value={id} onChange={event => setId(event.target.value)} inputMode="numeric" placeholder="1" required /></label>
        <button className="button">Open order</button>
      </form>
    </div>
    {vault && <div className="order-box">
      <h2>My recent orders</h2>
      <p className="hint">Matches within the latest 30 orders. Older orders remain available by number.</p>
      <div className="buttons"><WalletButton wallet={wallet} /><button className="button" onClick={load} disabled={pending}>{pending ? "Loading…" : "Load my orders"}</button></div>
      {orders?.length === 0 && <p className="notice">No recent orders were found for this wallet.</p>}
      {orders && <ul>{orders.map(order => <li key={order.id}><Link href={`/order/${order.id}`}>#{order.id} · {order.service}</Link> ({statuses[order.status]})</li>)}</ul>}
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
