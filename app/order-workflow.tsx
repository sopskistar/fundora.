"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BaseError, ContractFunctionRevertedError, isAddress, parseEventLogs, zeroAddress, type Hash,
} from "viem";
import {
  amount, asset, assetLabel, chain, erc20Abi, explorer, environment, parseAmount, paymentError, publicClient,
  readDeployment, same, statuses, timestamp, vault, vaultAbi,
} from "../lib/chain";
import { WalletButton, useWallet } from "./wallet";

const unavailable = "Protected transactions will be available once a Fundora demo vault is configured.";
const limit = (1n << 128n) - 1n;

function Breakdown({ total, upfront, protectedAmount }: { total: bigint; upfront: bigint; protectedAmount: bigint }) {
  return <div>
    <div className="line"><span>Order payment</span><strong>{amount(total)}</strong></div>
    <div className="line"><span>Upfront allocation</span><strong>{amount(upfront)}</strong></div>
    <div className="line protected"><span>Protected allocation</span><strong>{amount(protectedAmount)}</strong></div>
  </div>;
}

export function CreateOrder() {
  const wallet = useWallet();
  const router = useRouter();
  const [total, setTotal] = useState("100000");
  const [upfront, setUpfront] = useState("40000");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  let totalPreview = 0n;
  let upfrontPreview = 0n;

  try {
    totalPreview = parseAmount(total, 6);
    upfrontPreview = parseAmount(upfront, 6);
  } catch {
    // The field retains partial input while the user edits it.
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    const field = (name: string) => String(fields.get(name) || "").trim();
    setError("");
    setStatus("");
    setPending(true);

    try {
      const deployment = await readDeployment();
      const customer = field("customer");
      const resolver = field("resolver") || zeroAddress;
      const deadlineMs = Date.parse(field("deadline"));
      const reviewMinutes = Number(field("review"));
      const combined = parseAmount(total, deployment.precision);
      const advance = parseAmount(upfront, deployment.precision);
      const service = field("service");
      const acceptance = field("acceptance");

      if (!isAddress(customer) || !isAddress(resolver)) throw new Error("Enter valid customer and optional resolver wallet addresses.");
      if (!Number.isFinite(deadlineMs) || deadlineMs <= Date.now()) throw new Error("Choose a future delivery date.");
      if (!Number.isInteger(reviewMinutes) || reviewMinutes < 1 || reviewMinutes > 43200) throw new Error("Choose a review period from 1 minute to 30 days.");
      if (advance <= 0n || advance >= combined || combined > limit) throw new Error("The upfront release must be greater than zero and smaller than the total.");
      const encoder = new TextEncoder();
      if (!service || !acceptance || encoder.encode(service).length > 280 || encoder.encode(acceptance).length > 560) {
        throw new Error("Enter a service and acceptance criteria within the indicated text limits.");
      }
      const session = await wallet.connect();
      if (!session) return;
      if (same(session.account, customer)) throw new Error("The merchant and customer must use different wallets.");
      const { request } = await publicClient.simulateContract({
        address: deployment.address, abi: vaultAbi, functionName: "create", account: session.account,
        args: [{ customer, resolver, total: combined, upfront: advance, deadline: BigInt(Math.floor(deadlineMs / 1000)),
          reviewPeriod: BigInt(reviewMinutes * 60), service, acceptance }],
      });
      const hash = await session.wallet.writeContract(request);
      setStatus("Order submitted. Waiting for confirmation…");
      const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
      if (receipt.status !== "success") throw new Error("The order transaction reverted.");
      const logs = parseEventLogs({ abi: vaultAbi, eventName: "OrderCreated", logs: receipt.logs });
      const created = logs.find(log => same(log.address, deployment.address));
      if (!created) throw new Error("The confirmed transaction did not emit an order reference.");
      router.push(`/order/${created.args.id}`);
    } catch (failure) {
      setError(paymentError(failure));
    } finally {
      setPending(false);
    }
  }

  return <section className="wrap section">
    <div className="page-intro"><h1>Create a protected order.</h1><p>Agree on the work, the upfront release and the conditions for the remaining payment.</p></div>
    <div className="order-layout">
      <form className="order-box field-list" onSubmit={submit}>
        <p className="hint">Demo asset · {assetLabel}. Order descriptions and wallet addresses are public. Keep names, contact details, measurements and private information out of these fields.</p>
        <label>Customer wallet<input name="customer" placeholder="0x…" required /></label>
        <label>Service description<input name="service" maxLength={280} placeholder="Custom outfit" required /></label>
        <div className="inputs compact">
          <label>Total ({assetLabel})<input aria-label="Order total" inputMode="decimal" value={total} onChange={event => setTotal(event.target.value)} required /></label>
          <label>Upfront ({assetLabel})<input aria-label="Order upfront" inputMode="decimal" value={upfront} onChange={event => setUpfront(event.target.value)} required /></label>
        </div>
        <label>Delivery deadline<input name="deadline" type="datetime-local" required /><small>Use your device’s local time.</small></label>
        <label>Acceptance criteria<textarea name="acceptance" maxLength={560} rows={3} placeholder="Agree the fit and finishing at collection" required /></label>
        <fieldset className="field-list"><legend>Cancellation and review</legend>
          <p className="hint">The merchant may approve a refund of the protected balance. After the delivery deadline plus the review period, the customer may claim it back unless a dispute is open.</p>
          <label>Review period (minutes)<input name="review" type="number" min={1} max={43200} defaultValue={1440} required /></label>
          <label>Agreed dispute resolver wallet (optional)<input name="resolver" placeholder="0x…" /><small>The resolver can award the protected amount to one party. If unresolved after seven days, the customer can reclaim it. Prototype dispute workflow.</small></label>
        </fieldset>
        {!vault || !asset ? <p className="notice">{unavailable} <Link href="/demo">Try an illustrative order.</Link></p> :
          <button className="button" disabled={pending}>{pending ? "Creating order…" : "Review in wallet and create order"}</button>}
        {status && <p role="status">{status}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {wallet.error && <p className="error" role="alert">{wallet.error}</p>}
      </form>
      <aside className="order-box">
        <span className="pill">Draft · {assetLabel}</span><h2>Payment allocation</h2>
        <Breakdown total={totalPreview} upfront={upfrontPreview} protectedAmount={totalPreview > upfrontPreview ? totalPreview - upfrontPreview : 0n} />
        <p className="notice">The upfront amount moves to the tailor when funding succeeds. Only the protected amount can return through this order’s cancellation rules.</p>
      </aside>
    </div>
  </section>;
}

async function fetchOrder(id: bigint) {
  const { address, token } = await readDeployment();
  const block = await publicClient.getBlock({ blockTag: "latest" });
  const order = await publicClient.readContract({ address, abi: vaultAbi, functionName: "getOrder", args: [id], blockNumber: block.number });
  return { order, address, token, now: block.timestamp };
}

type Snapshot = Awaited<ReturnType<typeof fetchOrder>>;
type Task = "accept" | "fund" | "submitDelivery" | "dispute" | 0 | 1 | 2 | 3 | 4;

export function OrderDetail({ orderId }: { orderId: string }) {
  const id = BigInt(orderId);
  const wallet = useWallet();
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [receipt, setReceipt] = useState<Hash>();
  const [copied, setCopied] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await fetchOrder(id);
      setSnapshot(next);
      setLoadError("");
    } catch (failure) {
      const decoded = failure instanceof BaseError && failure.walk(e => e instanceof ContractFunctionRevertedError);
      setLoadError(decoded instanceof ContractFunctionRevertedError && decoded.data?.errorName === "UnknownOrder"
        ? "No order with this reference exists on the configured vault."
        : paymentError(failure));
    }
  }, [id]);

  useEffect(() => {
    if (!vault || !asset) return;
    const initial = window.setTimeout(refresh, 0);
    const timer = window.setInterval(refresh, 12000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [refresh]);

  async function run(task: Task) {
    if (pending || !snapshot || loadError || !wallet.account) return;
    const plannedAccount = wallet.account;
    setPending(true);
    setError("");
    setReceipt(undefined);
    setMessage("");
    try {
      const session = await wallet.connect();
      if (!session) return;
      if (!same(session.account, plannedAccount)) throw new Error("The wallet account changed. Review available actions for the new account.");
      const { order, address, token } = await fetchOrder(id);
      const base = { address, abi: vaultAbi, account: session.account };
      let hash: Hash;
      if (typeof task === "number") {
        const commitment = await publicClient.readContract({ ...base, functionName: "actionCommitment", args: [id, task] });
        const { request } = await publicClient.simulateContract({ ...base, functionName: "execute", args: [id, task, commitment] });
        hash = await session.wallet.writeContract(request);
      } else if (task === "fund") {
        const approved = await publicClient.readContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [session.account, address] });
        if (approved < order.terms.total) {
          const { request } = await publicClient.simulateContract({
            address: token, abi: erc20Abi, account: session.account, functionName: "approve", args: [address, order.terms.total],
          });
          const approval = await session.wallet.writeContract(request);
          setMessage("Token approval submitted. Funding follows after approval confirms.");
          const approvalReceipt = await publicClient.waitForTransactionReceipt({ hash: approval, timeout: 120_000 });
          if (approvalReceipt.status !== "success") throw new Error("The token approval reverted.");
        }
        const { request } = await publicClient.simulateContract({ ...base, functionName: "fund", args: [id, order.termsHash] });
        hash = await session.wallet.writeContract(request);
      } else if (task === "accept") {
        const { request } = await publicClient.simulateContract({ ...base, functionName: "accept", args: [id, order.termsHash] });
        hash = await session.wallet.writeContract(request);
      } else {
        const { request } = await publicClient.simulateContract({ ...base, functionName: task, args: [id] });
        hash = await session.wallet.writeContract(request);
      }
      setMessage("Transaction submitted. Waiting for confirmation…");
      const confirmed = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
      if (confirmed.status !== "success") throw new Error("The transaction reverted. Review the order’s current state.");
      setReceipt(confirmed.transactionHash);
      setMessage(`Confirmed in block ${confirmed.blockNumber}.`);
      await refresh();
    } catch (failure) {
      setError(paymentError(failure));
      setMessage("");
      await refresh();
    } finally {
      setPending(false);
    }
  }

  if (!vault || !asset) return <section className="wrap section narrow"><h1>Track order #{orderId}</h1><p className="notice">{unavailable}</p><div className="buttons"><Link className="button" href="/demo">Try the guided demo</Link></div></section>;
  if (!snapshot) return <section className="wrap section narrow"><h1>Track order #{orderId}</h1>{loadError
    ? <><p className="error" role="alert">{loadError}</p><div className="buttons"><button className="button" onClick={refresh}>Retry</button></div></>
    : <p role="status">Reading order from {chain.name}…</p>}</section>;

  const { order, now } = snapshot;
  const { terms } = order;
  const merchant = same(wallet.account, order.merchant);
  const customer = same(wallet.account, terms.customer);
  const resolver = same(wallet.account, terms.resolver) && terms.resolver !== zeroAddress;
  const reviewEnds = terms.deadline + terms.reviewPeriod;
  const funded = order.status >= 3;
  const closed = order.status >= 6;
  const protectedAmount = funded ? terms.total - order.released - order.settled - order.refunded : terms.total - terms.upfront;
  const tasks: Array<[Task, string]> = [];
  if (customer && order.status === 1 && now < terms.deadline) tasks.push(["accept", "Accept these exact terms"]);
  if (customer && order.status === 2 && now < terms.deadline) tasks.push(["fund", "Approve and fund order"]);
  if (merchant && order.status === 3 && now <= terms.deadline) tasks.push(["submitDelivery", "Submit delivery"]);
  if (merchant && [3, 4].includes(order.status)) tasks.push([1, "Approve protected refund"]);
  if (customer && order.status === 4 && now < reviewEnds) tasks.push([0, "Accept delivery and pay tailor"]);
  if ((merchant || customer) && terms.resolver !== zeroAddress && [3, 4].includes(order.status) && now < reviewEnds) tasks.push(["dispute", "Open dispute"]);
  if (customer && funded && !closed && (order.status === 5 ? now >= order.resolveBy : now >= reviewEnds)) tasks.push([4, "Claim eligible refund"]);
  if (resolver && order.status === 5 && now < order.resolveBy) tasks.push([2, "Award balance to merchant"], [3, "Return balance to customer"]);

  return <section className="wrap section">
    <div className="page-intro"><span className="pill">Order #{orderId} · {statuses[order.status]}</span><h1>{terms.service}</h1><p>{chain.name} · {assetLabel} demonstration units</p></div>
    <div className="order-layout">
      <div className="stack">
        <div className="order-box">
          <h2>Agreed terms</h2>
          <dl className="fact-list">
            <dt>Merchant</dt><dd>{order.merchant}</dd>
            <dt>Customer</dt><dd>{terms.customer}</dd>
            <dt>Delivery deadline</dt><dd>{timestamp(terms.deadline)}</dd>
            <dt>Delivery acceptance</dt><dd>{terms.acceptance}</dd>
            <dt>Review ends</dt><dd>{timestamp(reviewEnds)}</dd>
            <dt>Dispute resolver</dt><dd>{terms.resolver === zeroAddress ? "None agreed" : terms.resolver}</dd>
            {order.status === 5 && <><dt>Resolver window ends</dt><dd>{timestamp(order.resolveBy)}</dd></>}
          </dl>
          <p className="hint">Merchant-approved cancellation can return the protected balance. After review ends, the customer can claim the protected balance when eligible. An agreed resolver can decide a dispute during a seven-day window.</p>
          <details><summary>Technical terms commitment</summary><code>{order.termsHash}</code></details>
          <div className="buttons"><button className="button secondary" onClick={async () => {
            try { await navigator.clipboard.writeText(window.location.href); setCopied(true); }
            catch { setError("The clipboard is unavailable. Copy the order link from your browser address bar."); }
          }}>{copied ? "Order link copied" : "Copy customer order link"}</button></div>
        </div>
        <div className="order-box">
          <h2>Order actions</h2>
          <p className="hint">{wallet.account ? merchant ? "Using the merchant wallet." : customer ? "Using the customer wallet." : resolver ? "Using the agreed resolver wallet." : "This wallet has no role in the order." : "Connect a wallet to see which actions you can take."}</p>
          <div className="buttons"><WalletButton wallet={wallet} />
            {tasks.map(([task, label]) => <button key={task} className="button" disabled={pending || Boolean(loadError)} onClick={() => void run(task)}>{label}</button>)}
          </div>
          {wallet.account && !tasks.length && <p className="hint">No action is available to this wallet right now.</p>}
          {message && <p className="notice" role="status">{message}</p>}
          {error && <p className="error" role="alert">{error}</p>}
          {loadError && <p className="error" role="alert">Order data could not refresh. {loadError}</p>}
          {receipt && <p className="break-word">{environment === "mainnet" ? <a href={`${explorer}/tx/${receipt}`}>View confirmed receipt</a> : <>Fork transaction <code>{receipt}</code></>}</p>}
        </div>
      </div>
      <aside className="order-box">
        <h2>{closed ? "Final receipt" : "Payment breakdown"}</h2>
        <Breakdown total={terms.total} upfront={terms.upfront} protectedAmount={terms.total - terms.upfront} />
        {funded && <>
          <div className="line"><span>Released to merchant</span><strong>{amount(order.released)}</strong></div>
          <div className="line protected"><span>Still protected</span><strong>{amount(protectedAmount)}</strong></div>
          <div className="line"><span>Later paid to merchant</span><strong>{amount(order.settled)}</strong></div>
          <div className="line"><span>Returned to customer</span><strong>{amount(order.refunded)}</strong></div>
        </>}
        <p className="notice">The initial release is not automatically recoverable. Demonstration units have no conversion or redemption rights.</p>
      </aside>
    </div>
  </section>;
}
