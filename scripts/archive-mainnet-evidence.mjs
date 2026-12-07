import { readFileSync, writeFileSync } from "node:fs";
import { ContractFunctionRevertedError, createPublicClient, http, isAddressEqual, parseEventLogs } from "viem";

const [resultPath, planPath] = process.argv.slice(2);
if (!resultPath || !planPath) throw new Error("Pass the confirmed receipt record and approved unsigned plan.");
const read = path => JSON.parse(readFileSync(path, "utf8"));
const state = read(resultPath);
const plan = read(planPath);
const abi = read("out/Fundora.sol/Fundora.json").abi;
const assetAbi = read("out/DemoAsset.sol/DemoAsset.json").abi;
const rpc = ["https://rpc.xlayer.tech", "https://xlayerrpc.okx.com"].map(url => createPublicClient({ transport: http(url, { timeout: 8000 }) }));
const { vault, asset, receipts } = state;
if (state.chainId !== 196 || receipts.length !== 13 || !state.accounting ||
  !isAddressEqual(vault, plan.expectedVault) || !isAddressEqual(asset, plan.expectedAsset)) throw new Error("Expected a complete approved mainnet record.");
const [deployer, merchant, customer] = plan.wallets.map(wallet => wallet.address);
const closeEvents = [];
let totalFeeWei = 0n;
const json = value => JSON.stringify(value, (_, item) => typeof item === "bigint" ? item.toString() : item, 2) + "\n";

if ((await Promise.all(rpc.map(client => client.getChainId()))).some(id => id !== 196)) throw new Error("RPC chain mismatch.");
for (const item of receipts) {
  const [first, second] = await Promise.all(rpc.map(client => client.getTransactionReceipt({ hash: item.hash })));
  const row = plan.transactions[item.step - 1];
  if (!row || first.status !== "success" || second.status !== "success" || first.blockHash !== second.blockHash ||
    first.blockNumber !== BigInt(item.block) || !isAddressEqual(first.from, row.from)) throw new Error(`Receipt mismatch at step ${item.step}.`);
  const fee = receipt => receipt.gasUsed * receipt.effectiveGasPrice + BigInt(receipt.l1Fee ?? 0) + BigInt(receipt.operatorFee ?? 0);
  if (fee(first) !== fee(second)) throw new Error(`Fee mismatch at step ${item.step}.`);
  totalFeeWei += fee(first);
  if (item.step === 8 || item.step === 13) {
    const logs = parseEventLogs({ abi, logs: first.logs, eventName: "TapeOutDecision" }).filter(log => isAddressEqual(log.address, vault));
    const expectedId = item.step === 8 ? 1n : 2n;
    if (logs.length !== 1 || logs[0].args.id !== expectedId || logs[0].args.input !== 3 || logs[0].args.output !== "0x01") {
      throw new Error("The canonical TapeOut decision could not be verified.");
    }
    closeEvents.push(logs[0].args);
  }
}

async function snapshots(client, id, blockNumber) {
  const options = { address: vault, abi, args: [id], blockNumber };
  const [order, protectedAmount] = await Promise.all([
    client.readContract({ ...options, functionName: "getOrder" }),
    client.readContract({ ...options, functionName: "protectedBalance" }),
  ]);
  return { released: order.released, protected: protectedAmount, settled: order.settled, refunded: order.refunded, status: order.status };
}
const fundingBlock = receipts[5].block;
const deliveryBlock = receipts[6].block;
const finalBlock = receipts.at(-1).block;
const addresses = [merchant, customer, vault];
const balances = await Promise.all(rpc.map(client => Promise.all(addresses.map(address =>
  client.readContract({ address: asset, abi: assetAbi, functionName: "balanceOf", args: [address], blockNumber: BigInt(finalBlock) })))));
if (balances.some(result => result[0] !== 140_000_000_000n || result[1] !== 9_860_000_000_000n || result[2] !== 0n)) {
  throw new Error("Final merchant, customer or vault token balances differ from the approved demonstration.");
}
if (totalFeeWei > 320_000_000_000_000n) throw new Error("Confirmed fees exceed the approved allocation.");
const cases = [
  { title: "Withdraw before delivery acceptance", actor: "Merchant", account: merchant, id: 1n, action: 0, block: fundingBlock, expected: "NotAuthorized" },
  { title: "Approve a customer’s delivery from another wallet", actor: "Deployer", account: deployer, id: 1n, action: 0, block: deliveryBlock, expected: "NotAuthorized" },
  { title: "Cancel before the review period expires", actor: "Customer", account: customer, id: 1n, action: 4, block: fundingBlock, expected: "WindowOpen" },
  { title: "Replay an already settled TapeOut decision", actor: "Customer", account: customer, id: 1n, action: 0, block: finalBlock, expected: "ActionMismatch", commitment: closeEvents[0].commitment },
  { title: "Reuse order A authorization on order B", actor: "Customer", account: customer, id: 2n, action: 0, block: finalBlock, expected: "ActionMismatch", commitment: closeEvents[0].commitment },
  { title: "Issue a second refund after cancellation", actor: "Merchant", account: merchant, id: 2n, action: 1, block: finalBlock, expected: "InvalidState" },
];

const attacks = [];
for (const scenario of cases) {
  const blockNumber = BigInt(scenario.block);
  const outcomes = await Promise.all(rpc.map(async client => {
    const before = await snapshots(client, scenario.id, blockNumber);
    const commitment = scenario.commitment ?? await client.readContract({
      address: vault, abi, functionName: "actionCommitment", args: [scenario.id, scenario.action], blockNumber,
    });
    let observed = "Unexpected success";
    try {
      await client.simulateContract({ address: vault, abi, functionName: "execute",
        args: [scenario.id, scenario.action, commitment], account: scenario.account, blockNumber });
    } catch (error) {
      const decoded = error.walk?.(nested => nested instanceof ContractFunctionRevertedError);
      observed = decoded?.data?.errorName || "RPC could not decode the revert";
    }
    return { observed, before, after: await snapshots(client, scenario.id, blockNumber) };
  }));
  if (json(outcomes[0]) !== json(outcomes[1]) || outcomes[0].observed !== scenario.expected ||
    json(outcomes[0].before) !== json(outcomes[0].after)) {
    throw new Error(`Security check requires review: ${scenario.title}. ${outcomes.map(x => x.observed).join(", ")}.`);
  }
  attacks.push({ title: scenario.title, actor: scenario.actor, order: scenario.id.toString(), block: scenario.block,
    action: scenario.action, reason: outcomes[0].observed, before: outcomes[0].before, after: outcomes[0].after });
}
writeFileSync("evidence/mainnet.json", json({ ...state, totalFeeWei, finalTokenBalances: { merchant: balances[0][0], customer: balances[0][1], vault: balances[0][2] }, attacks }));
console.log("Archived 13 verified public-chain receipts and six confirmed mainnet read-only checks.");
