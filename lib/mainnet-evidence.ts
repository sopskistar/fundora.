import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Hash } from "viem";
import { asset, environment, vault } from "./chain";
import type { RecordItem } from "./evidence";

type Snapshot = { released: string; protected: string; settled: string; refunded: string; status: number };

export type MainnetEvidence = {
  chainId: 196;
  asset: string;
  vault: string;
  processor: string;
  circuit: number;
  receipts: Array<{
    step: number; label: string; hash: Hash; block: string;
    events: Array<{ eventName: string; args: Record<string, string | number> }>;
  }>;
  accounting: { firstOrder: Snapshot; secondOrder: Snapshot; liability: string };
  attacks: Array<{ title: string; actor: string; order: string; block: string; action: number; reason: string; before: Snapshot; after: Snapshot }>;
  sources?: { vault: string; asset: string };
};

export function verifiedMainnetEvidence(): MainnetEvidence | undefined {
  if (environment !== "mainnet" || !vault || !asset) return;
  try {
    const data = JSON.parse(readFileSync(join(process.cwd(), "evidence", "mainnet.json"), "utf8")) as MainnetEvidence;
    if (data.chainId === 196 && data.receipts.length === 13 &&
        data.vault.toLowerCase() === vault.toLowerCase() && data.asset.toLowerCase() === asset.toLowerCase()) return data;
  } catch {
    // The public deployment can precede an archived demonstration.
  }
}

export function archivedOrderReceipts(): RecordItem[] {
  const archive = verifiedMainnetEvidence();
  if (!archive) return [];
  return archive.receipts.flatMap(receipt => {
    const orderEvent = receipt.events.find(event => "id" in event.args);
    if (!orderEvent) return [];
    const row: RecordItem = { order: String(orderEvent.args.id), label: receipt.label, hash: receipt.hash, block: receipt.block };
    const funding = receipt.events.find(event => event.eventName === "OrderFunded");
    const closed = receipt.events.find(event => event.eventName === "OrderClosed");
    if (funding) {
      row.amount = String(funding.args.total);
      row.released = String(funding.args.released);
      row.protected = String(funding.args.protectedAmount);
    }
    if (closed) row[receipt.step === 8 ? "settled" : "refunded"] = String(closed.args.amount);
    return [row];
  }).reverse();
}
