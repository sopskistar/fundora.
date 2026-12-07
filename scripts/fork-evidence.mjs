import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createPublicClient, createWalletClient, defineChain, http, encodeFunctionData, parseAbi, parseEventLogs, zeroAddress } from "viem";

const url = process.env.FUNDORA_FORK_URL || "http://127.0.0.1:8556";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw new Error("This script only accepts a loopback Anvil fork.");
const publicClient = createPublicClient({ transport: http(url) });
const wallet = createWalletClient({ chain: defineChain({ id: 196, name: "Local X Layer fork", nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 }, rpcUrls: { default: { http: [url] } } }), transport: http(url) });
const [info, id, accounts] = await Promise.all([
  publicClient.request({ method: "web3_clientVersion" }),
  publicClient.getChainId(),
  wallet.getAddresses(),
]);
if (!info.toLowerCase().includes("anvil") || id !== 196 || accounts.length < 3) {
  throw new Error("Expected separate unlocked test identities and Anvil fork chain ID 196.");
}
const processor = "0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF";
if (!(await publicClient.getCode({ address: processor }))) throw new Error("The real Cerebr processor is missing.");
const [merchant, customer, stranger] = accounts;
const readArtifact = name => JSON.parse(readFileSync(`out/${name}.sol/${name}.json`, "utf8"));
const tokenArtifact = readArtifact("DemoAsset");
const vaultArtifact = readArtifact("Fundora");
const transactions = [];
const attacks = [];
const total = 100_000_000_000n, upfront = 40_000_000_000n;

async function included(hash) {
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`Transaction reverted: ${hash}`);
  return receipt;
}

const assetDeploy = await included(await wallet.deployContract({
  account: merchant, abi: tokenArtifact.abi, bytecode: tokenArtifact.bytecode.object, args: [customer],
}));
const vaultDeploy = await included(await wallet.deployContract({
  account: merchant, abi: vaultArtifact.abi, bytecode: vaultArtifact.bytecode.object, args: [assetDeploy.contractAddress],
}));
const address = vaultDeploy.contractAddress;
const token = assetDeploy.contractAddress;
const vault = { address, abi: vaultArtifact.abi };
const erc20 = { address: token, abi: tokenArtifact.abi };
const read = (functionName, args) => publicClient.readContract({ ...vault, functionName, args });
const commit = (order, action) => read("actionCommitment", [order, action]);

async function send(account, contract, functionName, args, label, order) {
  const simulated = await publicClient.simulateContract({ ...contract, account, functionName, args });
  const receipt = await included(await wallet.writeContract({ ...simulated.request, account }));
  const events = parseEventLogs({ abi: vaultArtifact.abi, logs: receipt.logs }).filter(log => log.address.toLowerCase() === address.toLowerCase());
  if (label) transactions.push({
    order: String(order ?? simulated.result), label, hash: receipt.transactionHash, block: receipt.blockNumber.toString(),
    gas: receipt.gasUsed.toString(), gasPrice: receipt.effectiveGasPrice.toString(),
    events: events.map(event => ({ name: event.eventName, args: event.args })),
  });
  return simulated.result;
}

async function create() {
  const block = await publicClient.getBlock();
  const terms = { customer, resolver: zeroAddress, total, upfront, deadline: block.timestamp + 86_400n,
    reviewPeriod: 60n, service: "Custom outfit", acceptance: "Check the fit and agreed finish at collection." };
  return send(merchant, vault, "create", [terms], "Order created");
}

async function prepare(order) {
  const termsHash = (await read("getOrder", [order])).termsHash;
  await send(customer, vault, "accept", [order, termsHash], "Terms accepted", order);
  await send(customer, erc20, "approve", [address, total]);
  await send(customer, vault, "fund", [order, termsHash], "Working capital released", order);
  return termsHash;
}

async function state(order) {
  const result = await read("getOrder", [order]);
  return { released: result.released.toString(), protected: (await read("protectedBalance", [order])).toString(),
    settled: result.settled.toString(), refunded: result.refunded.toString(), status: result.status };
}

async function check({ key, actor, title, rule, account, order, functionName, args, expected, data }) {
  const before = await state(order);
  let result = "Unexpected success";
  let reason = "";
  try {
    if (data) await publicClient.call({ to: address, account, data });
    else await publicClient.simulateContract({ ...vault, account, functionName, args });
  } catch (error) {
    const decoded = error.walk?.(item => item.data?.errorName);
    reason = decoded?.data?.errorName || error.shortMessage || error.message;
    result = reason.includes(expected) ? "Rejected as expected" : "Unverified rejection";
  }
  const after = await state(order);
  if (JSON.stringify(before) !== JSON.stringify(after)) result = "State mismatch";
  attacks.push({ key, actor, title, rule, order: String(order), action: functionName, reason, expected, result, before, after });
}

const first = await create();
const terms = await prepare(first);
const second = await create();
await prepare(second);
const settle = 0, cancel = 1, expired = 4;
const execute = (meta, account, order, action, commitment, expected) => check({
  ...meta, account, order, functionName: "execute", args: [order, action, commitment], expected,
});

await execute({ key: 1, actor: "Merchant", title: "Withdraw before acceptance", rule: "Only the customer can accept submitted delivery." }, merchant, first, settle, await commit(first, settle), "NotAuthorized");
await check({ key: 2, actor: "Customer retry", title: "Trigger the upfront release twice", rule: "Funding releases the upfront amount once. The merchant has no separate withdrawal action.", account: customer, order: first, functionName: "fund", args: [first, terms], expected: "InvalidState" });
await execute({ key: 13, actor: "Customer", title: "Cancel before the deadline", rule: "Customer timeout refunds open only when the review window ends." }, customer, first, expired, await commit(first, expired), "WindowOpen");
await send(merchant, vault, "submitDelivery", [first], "Delivery submitted", first);
const accepted = await commit(first, settle);
await execute({ key: 3, actor: "Unrelated wallet", title: "Approve another customer’s delivery", rule: "Only the customer specified in the accepted terms can accept delivery." }, stranger, first, settle, accepted, "NotAuthorized");
await execute({ key: 4, actor: "Unrelated wallet", title: "Request somebody else’s refund", rule: "An unrelated wallet cannot trigger the refund decision." }, stranger, first, cancel, await commit(first, cancel), "NotAuthorized");
await execute({ key: 9, actor: "Customer", title: "Alter the action authorization", rule: "The exact action commitment is validated before TapeOut runs." }, customer, first, settle, `0x${((BigInt(accepted) ^ 1n).toString(16)).padStart(64, "0")}`, "ActionMismatch");
await execute({ key: 11, actor: "Customer", title: "Reuse a decision on a second order", rule: "The authorization binds the order ID as well as the current state." }, customer, second, settle, accepted, "ActionMismatch");
await execute({ key: 12, actor: "Unrelated wallet", title: "Spend another order’s protected balance", rule: "A cancellation decision requires the merchant for that specific order." }, stranger, second, cancel, await commit(second, cancel), "NotAuthorized");
const missing = (key, title, rule, signature, args) => check({
  key, title, rule, actor: "Merchant", account: merchant, order: first, functionName: signature, expected: "reverted",
  data: encodeFunctionData({ abi: parseAbi([`function ${signature}`]), functionName: signature.split("(")[0], args }),
});
await missing(7, "Change accepted terms", "The vault exposes no terms-editing function.", "updateTerms(uint256,bytes32)", [first, zeroAddress.padEnd(66, "0")]);
await missing(8, "Withdraw more than the authorized allocation", "The vault exposes no amount-based withdrawal. The order determines the amount and recipient.", "withdraw(uint256,uint256)", [first, total + 1n]);

await send(customer, vault, "execute", [first, settle, accepted], "Protected settlement", first);
await execute({ key: 5, actor: "Customer", title: "Settle a completed order twice", rule: "Completed is a terminal state." }, customer, first, settle, await commit(first, settle), "InvalidState");
await execute({ key: 10, actor: "Customer", title: "Replay the consumed authorization", rule: "State in the commitment changes after execution." }, customer, first, settle, accepted, "ActionMismatch");
await send(merchant, vault, "execute", [second, cancel, await commit(second, cancel)], "Protected refund", second);
await execute({ key: 6, actor: "Merchant", title: "Refund a cancelled order twice", rule: "Cancelled is a terminal state." }, merchant, second, cancel, await commit(second, cancel), "InvalidState");
await execute({ key: 15, actor: "Customer", title: "Settle funds after cancellation", rule: "Cancellation consumes the protected liability." }, customer, second, settle, await commit(second, settle), "InvalidState");
const beforeClose = transactions.filter(transaction => transaction.label === "Protected settlement" || transaction.label === "Protected refund");
if (beforeClose.some(transaction => !transaction.events.some(event => event.name === "TapeOutDecision" && event.args.output === "0x01"))) {
  throw new Error("A protected payout did not emit the expected TapeOut decision.");
}
const paid = await state(first);
const returned = await state(second);
if (BigInt(paid.released) + BigInt(paid.settled) !== total || BigInt(returned.released) + BigInt(returned.refunded) !== total
  || BigInt(paid.protected) + BigInt(returned.protected) !== 0n || await read("liability", []) !== 0n) {
  throw new Error("Canonical accounting was inconsistent.");
}

const stringify = value => JSON.stringify(value, (_, item) => typeof item === "bigint" ? item.toString() : item, 2) + "\n";
mkdirSync("evidence", { recursive: true });
writeFileSync("evidence/fork.json", stringify({ environment: "Local X Layer mainnet fork", chainId: id, forkBlock: 77885023,
  vault: address, asset: token, processor, circuit: 1, tx: vaultDeploy.transactionHash, assetTx: assetDeploy.transactionHash,
  deploymentBlock: vaultDeploy.blockNumber, deploymentGas: vaultDeploy.gasUsed, assetDeploymentGas: assetDeploy.gasUsed,
  transactions, paid, returned, attacks: attacks.sort((a, b) => a.key - b.key) }));
writeFileSync(".env.local", [
  "NEXT_PUBLIC_ENVIRONMENT=fork", "NEXT_PUBLIC_CHAIN_ID=196", `NEXT_PUBLIC_RPC_URL=${url}`,
  `NEXT_PUBLIC_FUNDORA_ADDRESS=${address}`, `NEXT_PUBLIC_ASSET_ADDRESS=${token}`,
  `NEXT_PUBLIC_DEPLOYMENT_BLOCK=${vaultDeploy.blockNumber}`,
].join("\n") + "\n");
console.log(`Confirmed ${transactions.length} fork transactions and checked ${attacks.length} rejected calls.`);
if (attacks.some(attack => attack.result !== "Rejected as expected")) process.exitCode = 1;
