import { amount, assetLabel, explorer, statuses } from "../../lib/chain";
import { verifiedMainnetEvidence } from "../../lib/mainnet-evidence";
import fork from "../../evidence/fork.json";
import local from "../../evidence/local-tests.json";

export const metadata = { title: "Break Fundora" };

export default function BreakFundora() {
  const archive = verifiedMainnetEvidence();
  return <section className="wrap section narrow">
    <div className="page-intro"><h1>Break Fundora.</h1><p>Try to break the payment rules. See what the contract actually allows.</p></div>
    {archive?.attacks.length ? <div className="order-box">
      <h2>Checks on X Layer mainnet</h2>
      <p>Read-only calls were evaluated against the deployed Fundora vault at the recorded blocks. Both official RPCs returned the same results.</p>
      <div className="evidence-list">{archive.attacks.map(item => <details className="lab-case" key={item.title}>
        <summary>{item.title}<span>{item.reason}</span></summary>
        <p>{item.actor} · order #{item.order} · <a href={`${explorer}/block/${item.block}`}>block {item.block}</a></p>
        <div className="lab-state">{([["Before", item.before], ["After", item.after]] as const).map(([label, view]) =>
          <div key={label}><strong>{label}</strong><p>{statuses[view.status]}</p>
            <p>Released {amount(BigInt(view.released))}</p><p>Protected {amount(BigInt(view.protected))}</p>
            <p>Settled {amount(BigInt(view.settled))}</p><p>Refunded {amount(BigInt(view.refunded))}</p>
          </div>)}</div>
      </details>)}</div>
    </div> : null}
    <h2 className="subhead">Historical safety checks</h2>
    <div className="lab-list">
      {fork.attacks.map(item => <details className="lab-case" key={item.key}>
        <summary>{item.title}<span>{item.result}</span></summary>
        <p>{item.rule}</p>
        <dl className="fact-list">
          <dt>Actor</dt><dd>{item.actor}</dd>
          <dt>Attempted action</dt><dd>{item.action} on order #{item.order}</dd>
          <dt>Observed result</dt><dd><code>{item.reason}</code></dd>
          <dt>Environment</dt><dd>{fork.environment} · read-only simulation</dd>
        </dl>
        <div className="lab-state">{[["Before", item.before], ["After", item.after]].map(([label, snapshot]) => {
          if (typeof snapshot === "string") return null;
          return <div key={String(label)}><strong>{String(label)}</strong><p>{statuses[snapshot.status]}</p>
            <p>Released {amount(BigInt(snapshot.released))}</p><p>Protected {amount(BigInt(snapshot.protected))}</p>
            <p>Settled {amount(BigInt(snapshot.settled))}</p><p>Refunded {amount(BigInt(snapshot.refunded))}</p></div>;
        })}</div>
        <p className="hint">Amounts in {assetLabel}. <a href="/evidence#evidence">Recorded fork context</a></p>
      </details>)}
      <details className="lab-case">
        <summary>Token skims part of the transfer<span>{local.feeAsset === "Success" ? "Rejected as expected" : "Check unavailable"}</span></summary>
        <p>Exact-transfer checks revert a funding attempt if a token takes a transfer fee. Foundry observed the expected <code>UnsupportedAsset()</code> revert. The test checked that the order stayed accepted with zero released, protected, settled and refunded.</p>
        <dl className="fact-list"><dt>Actor</dt><dd>Customer using a fee-on-transfer fixture</dd><dt>Environment</dt><dd>Local Foundry contract test</dd><dt>Evidence</dt><dd><code>testFeeAssetCannotLeavePartiallyFundedOrder</code></dd></dl>
      </details>
    </div>
    <p className="notice">These are recorded checks against Fundora’s own isolated vault. Use the order demo to explore the allowed payment paths.</p>
  </section>;
}
