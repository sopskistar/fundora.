import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
  createPublicClient, http, isAddressEqual, keccak256, parseAbi,
  parseEther, parseEventLogs, parseTransaction, recoverTransactionAddress, serializeTransaction,
} from "viem";

const [, , file, checksum, firstArg, lastArg] = process.argv;
const checkOnly = firstArg === "--check";
const signedOnly = process.env.FUNDORA_SIGNED_ONLY === "1";
const first = checkOnly ? 1 : Number(firstArg);
const last = checkOnly ? 1 : Number(lastArg ?? firstArg);
if (!file || !checksum || !Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last > 13 || first > last) {
  throw new Error("Usage: node scripts/execute-mainnet.mjs <approved-plan> <sha256> <first-step> [last-step]");
}
if (!checkOnly && !signedOnly && (!process.stdin.isTTY || !process.stderr.isTTY)) throw new Error("Run this from an interactive terminal for Cast's hidden password prompts.");
const signer = (step) => {
  const run = spawnSync(process.execPath, ["scripts/sign-mainnet.mjs", file, checksum, step], { stdio: "inherit" });
  if (run.status !== 0) throw new Error("Local plan validation or signing stopped.");
};
signer("--check");

const plan = JSON.parse(readFileSync(file, "utf8"));
const { transactions: rows, wallets, expectedAsset: asset, expectedVault: vault, processor } = plan;
const signedDir = join(homedir(), ".foundry", "fundora-signed", checksum);
const endpoints = ["https://rpc.xlayer.tech", "https://xlayerrpc.okx.com"];
const clients = endpoints.map(url => createPublicClient({ transport: http(url, { retryCount: 1, timeout: 10000 }) }));
const [primary] = clients;
const artifact = name => JSON.parse(readFileSync(`out/${name}.sol/${name}.json`, "utf8"));
const token = artifact("DemoAsset");
const fundora = artifact("Fundora");
const caps = wallets.map(wallet => parseEther(wallet.spendingCeilingOKB));
if (caps.reduce((a, b) => a + b, 0n) > parseEther("0.00032") ||
    keccak256(token.bytecode.object) !== plan.bytecodeHash.asset ||
    keccak256(fundora.bytecode.object) !== plan.bytecodeHash.vault) {
  throw new Error("Spending ceiling or compiled artifacts differ from the approved plan.");
}

const oracle = "0x420000000000000000000000000000000000000F";
const oracleAbi = parseAbi(["function getL1Fee(bytes) view returns (uint256)", "function getOperatorFee(uint256) view returns (uint256)"]);
const circuitAbi = parseAbi(["function eval(uint256,bytes) view returns (bytes)", "function netlist(uint256) view returns (bytes)"]);
const state = { environment: "X Layer mainnet", planSha256: checksum, chainId: 196, vault, asset, processor, circuit: plan.circuit, receipts: [] };
const spent = wallets.map(() => 0n);
const canonicalLogs = logs => logs.map(log => [log.address.toLowerCase(), log.logIndex, log.data, log.topics]);
const json = value => JSON.stringify(value, (_, item) => typeof item === "bigint" ? item.toString() : item, 2) + "\n";
const published = "artifacts/mainnet-confirmed.json";
const same = (a, b) => Boolean(a && b && isAddressEqual(a, b));

async function verifyNetwork() {
  for (const client of clients) {
    if (await client.getChainId() !== 196) throw new Error("Wrong network from an official endpoint.");
    const [netlist, outputs] = await Promise.all([
      client.readContract({ address: processor, abi: circuitAbi, functionName: "netlist", args: [1n] }),
      Promise.all(["0x00", "0x01", "0x02", "0x03"].map(input =>
        client.readContract({ address: processor, abi: circuitAbi, functionName: "eval", args: [1n, input] }))),
    ]);
    if (netlist !== "0x0000000300000200000004000004" || outputs.join() !== "0x00,0x00,0x00,0x01") {
      throw new Error("The approved TapeOut circuit changed.");
    }
  }
}

async function reviewedRaw(index) {
  const path = join(signedDir, `step-${index + 1}.raw`);
  if (!existsSync(path)) return undefined;
  const raw = readFileSync(path, "utf8").trim();
  const parsed = parseTransaction(raw);
  const unsigned = { ...parsed };
  for (const field of ["r", "s", "v", "yParity"]) delete unsigned[field];
  if (!parsed.r || !parsed.s || serializeTransaction(unsigned) !== rows[index].unsigned ||
      !same(await recoverTransactionAddress({ serializedTransaction: raw }), rows[index].from)) {
    throw new Error(`Signed transaction at step ${index + 1} differs from the approved plan.`);
  }
  return raw;
}

async function checkedReceipts(hash) {
  for (let trial = 0; trial < 60; trial++) {
    const matches = await Promise.allSettled(clients.map(client => client.getTransactionReceipt({ hash })));
    if (matches.some(item => item.status === "fulfilled" && item.value.status === "reverted")) {
      throw new Error(`Transaction reverted ${hash}. Stop before further spending.`);
    }
    if (matches.every(item => item.status === "fulfilled")) {
      const [a, b] = matches.map(item => item.value);
      if (a.blockHash !== b.blockHash || a.blockNumber !== b.blockNumber || a.gasUsed !== b.gasUsed ||
        a.effectiveGasPrice !== b.effectiveGasPrice || a.contractAddress !== b.contractAddress ||
        json(canonicalLogs(a.logs)) !== json(canonicalLogs(b.logs))) throw new Error(`RPC receipts disagree for ${hash}.`);
      return a;
    }
    await sleep(1400);
  }
  throw new Error(`Could not confirm ${hash} against both official RPCs. Check the public receipt before continuing.`);
}

async function deployedCode(address, expected, blockNumber) {
  const values = await Promise.all(clients.map(client => client.getCode({ address, blockNumber })));
  if (values.some(value => value?.toLowerCase() !== expected.toLowerCase())) {
    throw new Error(`Runtime bytecode differs from the compiler artifact at ${address}.`);
  }
}

function boundVaultBytecode() {
  // These two IDs come from the compiler output for the checksum-pinned vault creation bytecode.
  const values = { "126": asset.slice(2), "128": "06" };
  let hex = fundora.deployedBytecode.object;
  const references = Object.entries(fundora.deployedBytecode.immutableReferences);
  if (references.length !== 2) throw new Error("Unexpected vault immutable layout.");
  for (const [id, locations] of references) {
    const value = values[id];
    if (!value) throw new Error("Unexpected immutable in compiler artifact.");
    for (const { start, length } of locations) {
      const offset = 2 + start * 2;
      if (length !== 32 || !/^0{64}$/.test(hex.slice(offset, offset + 64))) throw new Error("Invalid immutable placeholder.");
      hex = hex.slice(0, offset) + value.padStart(length * 2, "0") + hex.slice(offset + length * 2);
    }
  }
  return hex;
}

async function validateReceipt(index, receipt) {
  const row = rows[index];
  if (!same(receipt.from, row.from) || (row.transaction.to ? !same(receipt.to, row.transaction.to) : receipt.to !== null)) {
    throw new Error(`Step ${index + 1} receipt sender or destination differs.`);
  }
  if (index === 0) {
    if (!same(receipt.contractAddress, asset)) throw new Error("Unexpected demo asset address.");
    await deployedCode(asset, token.deployedBytecode.object, receipt.blockNumber);
    const minted = await primary.readContract({ address: asset, abi: token.abi, functionName: "balanceOf", args: [wallets[2].address], blockNumber: receipt.blockNumber });
    if (minted !== 10_000_000_000_000n) throw new Error("Initial demo allocation differs.");
  }
  if (index === 1) {
    if (!same(receipt.contractAddress, vault)) throw new Error("Unexpected vault address.");
    await deployedCode(vault, boundVaultBytecode(), receipt.blockNumber);
    const bound = await primary.readContract({ address: vault, abi: fundora.abi, functionName: "asset", blockNumber: receipt.blockNumber });
    if (!same(bound, asset)) throw new Error("Unexpected escrow asset.");
  }
  const events = parseEventLogs({ abi: fundora.abi, logs: receipt.logs, strict: true }).filter(event => same(event.address, vault));
  const expectedEvent = [null, null, "OrderCreated", "TermsAccepted", null, "OrderFunded", "DeliverySubmitted", "OrderClosed", "OrderCreated", "TermsAccepted", null, "OrderFunded", "OrderClosed"][index];
  const expectedOrder = index < 8 ? 1n : 2n;
  if (expectedEvent && !events.some(event => event.eventName === expectedEvent && event.args.id === expectedOrder)) {
    throw new Error(`Missing ${expectedEvent} for the approved order at step ${index + 1}.`);
  }
  if (index === 4 || index === 10) {
    const approvals = parseEventLogs({ abi: token.abi, logs: receipt.logs, eventName: "Approval", strict: true });
    if (!approvals.some(({ address, args }) => same(address, asset) && same(args.owner, row.from) &&
      same(args.spender, vault) && args.value === 100_000_000_000n)) throw new Error("Token approval differs from the plan.");
  }
  if (index === 5 || index === 11) {
    const funding = events.find(event => event.eventName === "OrderFunded");
    if (funding.args.id !== (index === 5 ? 1n : 2n) || funding.args.total !== 100_000_000_000n ||
        funding.args.released !== 40_000_000_000n || funding.args.protectedAmount !== 60_000_000_000n) {
      throw new Error("Upfront release or protected allocation differs from the plan.");
    }
    const amounts = await Promise.all(clients.map(client =>
      client.readContract({ address: vault, abi: fundora.abi, functionName: "protectedBalance", args: [expectedOrder], blockNumber: receipt.blockNumber })));
    if (amounts.some(value => value !== 60_000_000_000n)) throw new Error("Confirmed protected balance differs from the plan.");
  }
  if (index === 7 || index === 12) {
    const decision = events.find(event => event.eventName === "TapeOutDecision");
    const closed = events.find(event => event.eventName === "OrderClosed");
    const orderId = index === 7 ? 1n : 2n;
    const recipient = wallets[index === 7 ? 1 : 2].address;
    const action = index === 7 ? 0 : 1;
    if (decision?.args.input !== 3 || decision?.args.output !== "0x01" || decision.args.id !== orderId || decision.args.action !== action ||
      closed.args.action !== action || closed.args.id !== orderId || closed.args.amount !== 60_000_000_000n || !same(closed.args.recipient, recipient)) {
      throw new Error("Protected payout, recipient or TapeOut decision differs from the plan.");
    }
  }
  const fee = receipt.gasUsed * receipt.effectiveGasPrice + BigInt(receipt.l1Fee ?? 0) + BigInt(receipt.operatorFee ?? 0);
  spent[row.actor] += fee;
  if (spent[row.actor] > caps[row.actor]) throw new Error("Actual fees exceeded the approved wallet ceiling.");
  state.receipts.push({ step: index + 1, label: row.label, hash: receipt.transactionHash, block: receipt.blockNumber,
    timestamp: (await primary.getBlock({ blockNumber: receipt.blockNumber })).timestamp,
    gasUsed: receipt.gasUsed, effectiveGasPrice: receipt.effectiveGasPrice, events: events.map(({eventName,args}) => ({ eventName, args })) });
  writeFileSync(published, json(state), { mode: 0o600 });
  console.log(`Confirmed step ${index + 1} in block ${receipt.blockNumber}: ${receipt.transactionHash}`);
}

async function preflight(index) {
  const row = rows[index];
  const tx = row.transaction;
  if (Number(plan.runtimeInput.deadline) <= Date.now() / 1000 + 300) throw new Error("The approved order deadline is too close.");
  for (const client of clients) {
    const [chain, nonce, balance, fee, estimate, l1, operator] = await Promise.all([
      client.getChainId(),
      client.getTransactionCount({ address: row.from, blockTag: "pending" }),
      client.getBalance({ address: row.from }),
      client.getGasPrice(),
      client.estimateGas({ account: row.from, to: tx.to, data: tx.data, value: 0n }),
      client.readContract({ address: oracle, abi: oracleAbi, functionName: "getL1Fee", args: [row.unsigned] }),
      client.readContract({ address: oracle, abi: oracleAbi, functionName: "getOperatorFee", args: [BigInt(tx.gas)] }),
    ]);
    if (index === 0 || index === 1) {
      const code = await client.getCode({ address: index === 0 ? asset : vault });
      if (code && code !== "0x") throw new Error("The approved deployment address is already occupied.");
    }
    if (index === 2 || index === 8) {
      const count = await client.readContract({ address: vault, abi: fundora.abi, functionName: "orderCount" });
      if (count !== (index === 2 ? 0n : 1n)) throw new Error("The next order ID differs from the approved calldata.");
    }
    const alreadyApproved = rows.slice(index).filter(remaining => remaining.actor === row.actor).reduce((total, remaining) => total + BigInt(remaining.ceiling), 0n);
    if (chain !== 196 || nonce !== tx.nonce || fee > BigInt(tx.maxFeePerGas) || estimate > BigInt(tx.gas) ||
      l1 > BigInt(row.l1) * 3n || operator > BigInt(row.operator) * 3n ||
      balance < alreadyApproved || spent[row.actor] + alreadyApproved > caps[row.actor]) throw new Error(`Current chain conditions differ from the approved limits for step ${index + 1}.`);
  }
}

const reviewedBatch = new Map();
if (signedOnly) {
  for (let index = 0; index < last; index++) {
    const raw = await reviewedRaw(index);
    if (!raw) throw new Error(`Step ${index + 1} has not been signed locally.`);
    reviewedBatch.set(index, raw);
  }
  console.log(`Validated all ${last} local signatures against the approved plan before broadcasting.`);
}
await verifyNetwork();
if (checkOnly) {
  await preflight(0);
  console.log("Live preflight passed for step 1. No transaction was signed or broadcast.");
  process.exit(0);
}
// Verify every previously completed dependency again when resuming.
for (let index = 0; index < last; index++) {
  let raw = reviewedBatch.get(index) ?? await reviewedRaw(index);
  const old = raw ? keccak256(raw) : undefined;
  let existing;
  if (old) {
    const [a, b] = await Promise.allSettled(clients.map(client => client.getTransaction({ hash: old })));
    if (a.status === "fulfilled" || b.status === "fulfilled") existing = await checkedReceipts(old);
  }
  if (existing) {
    await validateReceipt(index, existing);
    continue;
  }
  if (index + 1 < first) throw new Error(`Step ${index + 1} has no confirmed receipt. Resume at that step.`);
  await preflight(index);
  if (!raw) {
    signer(String(index + 1));
    raw = await reviewedRaw(index);
  }
  if (!raw) throw new Error("The expected signed transaction file is missing.");
  await preflight(index);
  const hash = await primary.sendRawTransaction({ serializedTransaction: raw });
  if (hash !== keccak256(raw)) throw new Error("RPC returned an unexpected transaction hash.");
  console.log(`Submitted step ${index + 1}, checking both RPCs: ${hash}`);
  await validateReceipt(index, await checkedReceipts(hash));
}

if (last === rows.length) {
  const final = state.receipts.at(-1).block;
  const accounting = await Promise.all(clients.map(async client => {
    const read = (functionName, args) => client.readContract({address:vault,abi:fundora.abi,functionName,args,blockNumber:final});
    const [firstOrder, secondOrder, liability] = await Promise.all([read("getOrder",[1n]),read("getOrder",[2n]),read("liability",[])]);
    return { firstOrder, secondOrder, liability };
  }));
  const { firstOrder, secondOrder, liability } = accounting[0];
  if (json(accounting[0]) !== json(accounting[1]) || liability !== 0n ||
      firstOrder.status !== 6 || firstOrder.released !== 40_000_000_000n || firstOrder.settled !== 60_000_000_000n || firstOrder.refunded !== 0n ||
      secondOrder.status !== 7 || secondOrder.released !== 40_000_000_000n || secondOrder.settled !== 0n || secondOrder.refunded !== 60_000_000_000n) {
    throw new Error("Final accounting differs from the approved outcomes.");
  }
  state.accounting = accounting[0];
  writeFileSync(published, json(state), { mode: 0o600 });
  console.log(`Both mainnet orders verified. Public receipt metadata saved to ${published}.`);
}
