import { amount, assetLabel, statuses } from "../../lib/chain";
import fork from "../../evidence/fork.json";
import local from "../../evidence/local-tests.json";

export const metadata = { title: "Break Fundora" };

export default function BreakFundora() {
  return <section className="wrap section narrow">
    <div className="page-intro"><h1>Break Fundora.</h1><p>Try to break the payment rules. See what the contract actually allows.</p></div>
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
