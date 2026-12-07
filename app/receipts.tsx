"use client";

import { useEffect, useState } from "react";
import { type Hash } from "viem";
import { amount, assetLabel, explorer } from "../lib/chain";
import { type LiveEvidence, type RecordItem } from "../lib/evidence";
import fork from "../evidence/fork.json";

const historical: RecordItem[] = fork.transactions.map(transaction => {
  const funding = transaction.events.find(event => event.name === "OrderFunded");
  const close = transaction.events.find(event => event.name === "OrderClosed");
  const record: RecordItem = { ...transaction, hash: transaction.hash as Hash };
  if (funding) {
    const inputs: Record<string, string | undefined> = funding.args;
    record.amount = inputs.total;
    record.released = inputs.released;
    record.protected = inputs.protectedAmount;
  }
  if (close) {
    const outputs: Record<string, string | undefined> = close.args;
    record[transaction.label === "Protected settlement" ? "settled" : "refunded"] = outputs.amount;
  }
  return record;
});

export function LiveReceiptStrip({ archive = [] }: { archive?: RecordItem[] }) {
  const [live, setLive] = useState<LiveEvidence>();
  const [error, setError] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/evidence", { cache: "no-store", signal: AbortSignal.timeout(14000) });
        if (!response.ok) throw new Error("Receipt feed unavailable");
        const next = await response.json() as LiveEvidence;
        if (active) { setLive(next); setError(false); }
      } catch {
        if (active) { setLive(undefined); setError(true); }
      }
    }
    void load();
    const timer = setInterval(load, 45000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  const publicRecords = live?.source === "mainnet" && live.records.length ? live.records : archive.length ? archive : undefined;
  const records = publicRecords || historical;
  const label = publicRecords ? live?.block ? `Confirmed X Layer mainnet receipts through block ${live.block}.` : "Archived receipts from X Layer mainnet." : "Historical local X Layer fork receipts · demonstration activity.";
  return <>
    <p>{label}</p>
    {error && <p className="notice" role="status">Live receipt data is unavailable. Previously verified receipts are shown below.</p>}
    {live?.source === "mainnet" && !publicRecords && <p className="hint">No confirmed mainnet receipts in the current 100-block read window.</p>}
    {records.length > 0 ? <>
      <div className={`receipt-track ${paused ? "paused" : ""}`}>
        <div className="receipt-row">
          {[...records, ...records].map((record, index) => {
            const total = record.amount || record.settled || record.refunded;
            const clone = index >= records.length;
            return <a className="receipt" key={`${record.hash}-${index}`} aria-hidden={clone || undefined} tabIndex={clone ? -1 : undefined}
              href={publicRecords ? `${explorer}/tx/${record.hash}` : `/evidence#receipt-${record.hash}`}>
              <span className="receipt-order">Order #{record.order}</span>
              <span>{record.label}</span>
              {total && <strong>{amount(BigInt(total))} {assetLabel}</strong>}
              {(record.released && record.protected) && <small>{amount(BigInt(record.released))} released, {amount(BigInt(record.protected))} protected</small>}
              <small>{record.hash.slice(0, 11)}…{record.hash.slice(-6)}</small>
              <span className="receipt-block">Block {record.block}</span>
            </a>;
          })}
        </div>
      </div>
      <button type="button" className="button secondary receipt-toggle" onClick={() => setPaused(!paused)} aria-pressed={paused}>{paused ? "Resume receipts" : "Pause receipts"}</button>
    </> : <p className="notice">Verified transaction receipts will appear here after the first confirmed demonstration.</p>}
  </>;
}
