import { NextResponse } from "next/server";
import { parseEventLogs, type Hash } from "viem";
import { deploymentBlock, environment, publicClient, readDeployment, vault, vaultAbi } from "../../../lib/chain";
import { receiptLabels, type LiveEvidence, type RecordItem } from "../../../lib/evidence";

import { archivedOrderReceipts } from "../../../lib/mainnet-evidence";

const show = ["OrderCreated", "TermsAccepted", "OrderFunded", "DeliverySubmitted", "OrderClosed"] as const;
export const dynamic = "force-dynamic";

export async function GET() {
  if (!vault || deploymentBlock === undefined) return NextResponse.json({ source: "unconfigured", records: [] } satisfies LiveEvidence);
  const archive = archivedOrderReceipts();
  try {
    const { address } = await readDeployment();
    const latest = await publicClient.getBlockNumber();
    const from = latest > deploymentBlock + 4999n ? latest - 4999n : deploymentBlock;
    const logs = await publicClient.getLogs({ address, fromBlock: from, toBlock: latest });
    const parsed = parseEventLogs({ abi: vaultAbi, logs, eventName: [...show] }).reverse().slice(0, 30);
    const receiptHashes = [...new Set(parsed.map(log => log.transactionHash).filter((hash): hash is Hash => hash !== null))];
    const verified = new Map(await Promise.all(receiptHashes.map(async hash => [hash, await publicClient.getTransactionReceipt({ hash })] as const)));
    const records: RecordItem[] = [];
    for (const log of parsed) {
      if (!log.transactionHash || log.blockNumber === null) continue;
      const receipt = verified.get(log.transactionHash);
      if (receipt?.status !== "success" || receipt.blockHash !== log.blockHash) continue;
      const record: RecordItem = {
        order: log.args.id.toString(), hash: log.transactionHash, block: log.blockNumber.toString(), label: receiptLabels[log.eventName],
      };
      if (log.eventName === "OrderFunded") {
        record.amount = log.args.total.toString();
        record.released = log.args.released.toString();
        record.protected = log.args.protectedAmount.toString();
      }
      if (log.eventName === "OrderClosed") {
        const set = log.args.action === 0 || log.args.action === 2;
        record.label = set ? "Protected settlement" : "Protected refund";
        record[set ? "settled" : "refunded"] = log.args.amount.toString();
      }
      records.push(record);
    }

    const hashes = new Set(records.map(item => item.hash));
    return NextResponse.json({
      source: environment === "mainnet" ? "mainnet" : "fork",
      block: latest.toString(),
      records: [...records, ...archive.filter(item => !hashes.has(item.hash))],
    } satisfies LiveEvidence);
  } catch {
    if (archive.length) return NextResponse.json({ source: "mainnet", records: archive } satisfies LiveEvidence);
    return NextResponse.json({ error: "The configured RPC did not return verifiable receipts." }, { status: 503 });
  }
}
