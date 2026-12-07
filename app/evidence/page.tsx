import Link from "next/link";
import { asset, assetLabel, amount, chain, circuitId, explorer, processor, vault, environment } from "../../lib/chain";
import { CountMetric } from "../count-metric";
import { LiveReceiptStrip } from "../receipts";
import { archivedOrderReceipts, verifiedMainnetEvidence } from "../../lib/mainnet-evidence";
import fork from "../../evidence/fork.json";

export const metadata = { title: "Live evidence" };

export default function Evidence() {
  const archive = verifiedMainnetEvidence();
  const accounting = archive?.accounting;
  const settled = accounting?.firstOrder ?? fork.paid;
  const refunded = accounting?.secondOrder ?? fork.returned;
  const mainnet = environment === "mainnet" && vault && asset;
  return <section className="wrap section" id="evidence">
    <div className="page-intro"><h1>Live evidence.</h1><p>Trace the upfront release, protected funds and final decision from transaction receipts.</p></div>
    <div className="order-layout">
      <div className="order-box">
        <h2>Public chain</h2>
        <dl className="fact-list">
          <dt>Network</dt><dd>X Layer mainnet · chain 196</dd>
          <dt>Public Fundora vault</dt><dd>{mainnet ? <a href={`${explorer}/address/${vault}`}>{vault}</a> : "Awaiting a public deployment"}</dd>
          <dt>Public demo asset</dt><dd>{mainnet ? <a href={`${explorer}/address/${asset}`}>{assetLabel} · {asset}</a> : "Awaiting a public deployment"}</dd>
          <dt>TapeOut processor</dt><dd><a href={`${explorer}/address/${processor}`}>{processor}</a></dd>
          <dt>Circuit</dt><dd>Cerebr #{circuitId.toString()} · 2-input AND</dd>
          <dt>Processor check</dt><dd>{archive ? "Two positive TapeOut receipts verified on mainnet" : `Four inputs checked at X Layer block ${fork.forkBlock.toLocaleString("en-NG")}`}</dd>
          {archive && <>
            <dt>Vault deployment</dt><dd><a href={`${explorer}/tx/${archive.receipts[1].hash}`}>{archive.receipts[1].hash}</a></dd>
            <dt>Demo asset deployment</dt><dd><a href={`${explorer}/tx/${archive.receipts[0].hash}`}>{archive.receipts[0].hash}</a></dd>
            <dt>Source verification</dt><dd>{archive.sources ? <><a href={archive.sources.vault}>Vault</a> and <a href={archive.sources.asset}>demo asset</a></> : "Runtime bytecode matched the build. Public source verification pending."}</dd>
          </>}
        </dl>
        <p>TapeOut evaluates two inputs derived by the vault: whether the caller has authority and whether the order is eligible for the action. Physical delivery is accepted by the customer.</p>
      </div>
      <div className="order-box">
        <h2>Recorded fork run</h2>
        <dl className="fact-list">
          <dt>Environment</dt><dd>{fork.environment} · chain {chain.id === 196 ? chain.id : 196}</dd>
          <dt>Fork vault</dt><dd><code>{fork.vault}</code></dd>
          <dt>Fork asset</dt><dd><code>{fork.asset}</code></dd>
          <dt>Fork deployment</dt><dd><code>{fork.tx}</code></dd>
          <dt>Fork block</dt><dd>{fork.deploymentBlock}</dd>
        </dl>
        <p>The local fork used demo units with no conversion or redemption rights. Its transactions exist on the local fork.</p>
      </div>
    </div>
    {archive && <div className="order-box">
      <h2>Verified demonstration orders</h2>
      <div className="buttons">
        <Link className="button" href="/order/1">Order 1 · settled</Link>
        <Link className="button secondary" href="/order/2">Order 2 · cancelled</Link>
      </div>
    </div>}
    <div className="metrics" aria-label={archive ? "Accounting from the two mainnet demonstration orders" : "Accounting from the two funded fork orders"}>
      {[
        ["Funded orders", "2"],
        ["Working capital released", amount(BigInt(settled.released) + BigInt(refunded.released))],
        ["Protected across both orders", amount(BigInt(settled.settled) + BigInt(refunded.refunded))],
        ["Completed settlement", amount(BigInt(settled.settled))],
        ["Refunded on cancellation", amount(BigInt(refunded.refunded))],
        ["Remaining liability", amount(BigInt(accounting?.liability ?? "0"))],
      ].map(([label, value]) => <div className="metric" key={label}><span>{label}</span><strong><CountMetric value={Number(value.replaceAll(",", ""))} /></strong></div>)}
    </div>
    <p className="hint">Amounts above use {assetLabel}. Each funded order conserved its total across the initial payout, settlement or refund, and remaining liability.</p>
    <div className="section"><h2>Transaction receipts</h2><LiveReceiptStrip archive={archivedOrderReceipts()} /></div>
    {archive && <details className="order-box" open><summary>Full mainnet demonstration receipts</summary>
      <div className="evidence-list">{archive.receipts.map(record => <div className="lab-case" key={record.hash}>
        <strong>{record.label}</strong>
        <div className="break-word"><a href={`${explorer}/tx/${record.hash}`}>{record.hash}</a></div>
        <div className="hint">Block {record.block}</div>
        {record.events.some(event => event.eventName === "TapeOutDecision") && <p>TapeOut evaluated <code>0x03</code> to <code>0x01</code> in this transaction.</p>}
      </div>)}</div>
    </details>}
    <details className="order-box" open={!archive}><summary>Full historical fork receipts</summary>
      <div className="evidence-list">{fork.transactions.map(record => <div id={`receipt-${record.hash}`} className="lab-case" key={record.hash}>
        <strong>#{record.order} · {record.label}</strong>
        <div className="break-word"><code>{record.hash}</code></div>
        <div className="hint">Block {record.block} · {record.gas} gas</div>
        {record.events.find(event => event.name === "TapeOutDecision") && <p>TapeOut evaluated <code>0x03</code> to <code>0x01</code> in this transaction.</p>}
      </div>)}</div>
    </details>
  </section>;
}
