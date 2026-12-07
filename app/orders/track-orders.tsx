"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAbiItem } from "viem";
import { deploymentBlock, paymentError, publicClient, readDeployment, statuses, vault } from "../../lib/chain";
import { useWallet, WalletButton } from "../wallet";

const created = parseAbiItem("event OrderCreated(uint256 indexed id, address indexed merchant, address indexed customer, bytes32 termsHash)");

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
    if (deploymentBlock === undefined || pending) return;
    setPending(true);
    setError("");
    setOrders(undefined);
    try {
      const session = await wallet.connect();
      if (!session) return;
      const { address } = await readDeployment();
      const toBlock = await publicClient.getBlockNumber();
      const fromBlock = toBlock > deploymentBlock + 20_000n ? toBlock - 20_000n : deploymentBlock;
      const logs = (await Promise.all([
        publicClient.getLogs({ address, event: created, args: { merchant: session.account }, fromBlock, toBlock }),
        publicClient.getLogs({ address, event: created, args: { customer: session.account }, fromBlock, toBlock }),
      ])).flat().sort((a, b) => Number(b.blockNumber - a.blockNumber)).slice(0, 30);
      const { vaultAbi } = await import("../../lib/chain");
      const found = await Promise.all(logs.map(async log => {
        if (log.args.id === undefined) throw new Error("Missing order identifier in verified event.");
        const order = await publicClient.readContract({ address, abi: vaultAbi, functionName: "getOrder", args: [log.args.id] });
        return { id: log.args.id.toString(), service: order.terms.service, status: order.status };
      }));
      setOrders(found);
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
      <p className="hint">Up to 30 orders from the most recent 20,000 blocks. Older orders remain available by number.</p>
      <div className="buttons"><WalletButton wallet={wallet} /><button className="button" onClick={load} disabled={pending || deploymentBlock === undefined}>{pending ? "Loading…" : "Load my orders"}</button></div>
      {orders?.length === 0 && <p className="notice">No recent orders were found for this wallet.</p>}
      {orders && <ul>{orders.map(order => <li key={order.id}><Link href={`/order/${order.id}`}>#{order.id} · {order.service}</Link> ({statuses[order.status]})</li>)}</ul>}
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
