import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { rehearseMainnet } from "./rehearse-mainnet.mjs";
import {
  createPublicClient, encodeAbiParameters, encodeDeployData, encodeFunctionData, formatEther,
  getAddress, getContractAddress, http, isAddress, keccak256, parseAbi, parseEther, serializeTransaction, zeroAddress,
} from "viem";

const args = process.argv.slice(2);
if (args.length !== 3 || args.some(address => !isAddress(address))) throw new Error("Pass the three unlocked public addresses: deployer, merchant, customer.");
const [deployer, merchant, customer] = args.map(address => getAddress(address));
if (new Set([deployer, merchant, customer]).size !== 3 || [deployer, merchant, customer].includes(zeroAddress)) {
  throw new Error("Use three distinct, non-zero Fundora wallet addresses.");
}

const rpcUrls = ["https://rpc.xlayer.tech", "https://xlayerrpc.okx.com"];
const rpc = rpcUrls.map(url => createPublicClient({ transport: http(url, { timeout: 10000 }) }));
const [primary] = rpc;
const addresses = [deployer, merchant, customer];
const [heads, chainIds, prices] = await Promise.all([
  Promise.all(rpc.map(client => client.getBlockNumber())),
  Promise.all(rpc.map(client => client.getChainId())),
  Promise.all(rpc.map(client => client.getGasPrice())),
]);
if (chainIds.some(id => id !== 196)) throw new Error("X Layer mainnet chain ID verification failed.");
const tip = heads.reduce((a, b) => a < b ? a : b);
const [primaryState, secondaryState] = await Promise.all(rpc.map(async client => {
  const [block, wallets] = await Promise.all([
    client.getBlock({ blockNumber: tip }),
    Promise.all(addresses.map(async address => {
      const [balance, nonce, pendingNonce] = await Promise.all([
        client.getBalance({ address, blockNumber: tip }),
        client.getTransactionCount({ address, blockNumber: tip }),
        client.getTransactionCount({ address, blockTag: "pending" }),
      ]);
      return { balance, nonce, pendingNonce };
    })),
  ]);
  return { block, wallets };
}));
if (primaryState.block.hash !== secondaryState.block.hash || primaryState.wallets.some((wallet, index) => {
  const other = secondaryState.wallets[index];
  return wallet.balance !== other.balance || wallet.nonce !== other.nonce || wallet.pendingNonce !== other.pendingNonce;
})) throw new Error("The official RPCs disagree on the block, balances or nonces. Retry when they agree.");
if (primaryState.wallets.some(wallet => wallet.nonce !== wallet.pendingNonce)) {
  throw new Error("A Fundora wallet has a pending transaction or has changed since the quoted block.");
}
const block = primaryState.block;
const nonces = primaryState.wallets.map(wallet => wallet.nonce);
const balances = primaryState.wallets.map(wallet => wallet.balance);

const processor = "0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF";
const circuitAbi = parseAbi(["function eval(uint256 id, bytes input) view returns (bytes)", "function netlist(uint256 id) view returns (bytes)"]);
await Promise.all(rpc.map(async client => {
  const [code, outputs, netlist] = await Promise.all([
    client.getCode({ address: processor, blockNumber: tip }),
    Promise.all(["0x00", "0x01", "0x02", "0x03"].map(input => client.readContract({ address: processor, abi: circuitAbi, functionName: "eval", args: [1n, input], blockNumber: tip }))),
    client.readContract({ address: processor, abi: circuitAbi, functionName: "netlist", args: [1n], blockNumber: tip }),
  ]);
  if (!code || outputs.join() !== "0x00,0x00,0x00,0x01" || netlist !== "0x0000000300000200000004000004") {
    throw new Error("Current TapeOut code, netlist or truth table check failed.");
  }
}));

const asset = getContractAddress({ from: deployer, nonce: BigInt(nonces[0]) });
const vault = getContractAddress({ from: deployer, nonce: BigInt(nonces[0] + 1) });
const tokenArtifact = JSON.parse(readFileSync("out/DemoAsset.sol/DemoAsset.json", "utf8"));
const vaultArtifact = JSON.parse(readFileSync("out/Fundora.sol/Fundora.json", "utf8"));
const fork = JSON.parse(readFileSync("evidence/fork.json", "utf8"));
const have = label => fork.transactions.filter(tx => tx.label === label).map(tx => BigInt(tx.gas)).reduce((a, b) => a > b ? a : b, 0n);
const gasPrice = prices.reduce((a, b) => a > b ? a : b);
const maxFeePerGas = gasPrice * 3n;
const maxPriorityFeePerGas = gasPrice > (block.baseFeePerGas ?? 0n) ? gasPrice - (block.baseFeePerGas ?? 0n) : 1n;
const deadline = BigInt(Math.floor(Date.now() / 1000) + 6 * 3600);
const total = 100_000_000_000n;
const upfront = 40_000_000_000n;
const terms = { customer, resolver: zeroAddress, total, upfront, deadline, reviewPeriod: 60n,
  service: "Custom outfit (Fundora demo)", acceptance: "Fit and finish accepted by the customer at collection." };
const contractTerms = vaultArtifact.abi.find(item => item.name === "create").inputs[0];
const uint = { type: "uint256" };
const orderTerms = id => keccak256(encodeAbiParameters(
  [uint, { type: "address" }, { type: "address" }, uint, { type: "address" }, contractTerms],
  [196n, vault, asset, id, merchant, terms],
));
const action = (id, kind, state, recipient) => keccak256(encodeAbiParameters(
  [uint, { type: "address" }, uint, { type: "bytes32" }, { type: "uint8" }, { type: "uint8" }, { type: "uint64" }, { type: "address" }, { type: "uint128" }],
  [196n, vault, id, orderTerms(id), kind, state, 0n, recipient, total - upfront],
));

const plans = [];
function add(actor, label, gas, data, to) {
  const signer = [deployer, merchant, customer][actor];
  const nonce = nonces[actor]++;
  const gasLimit = (gas * 125n + 99n) / 100n;
  plans.push({ actor, label, estimateGas: gas, from: signer, transaction: { chainId: 196, type: "eip1559", nonce, to, data, value: 0n, gas: gasLimit,
    maxFeePerGas, maxPriorityFeePerGas } });
}
const call = (artifact, functionName, callArgs) => encodeFunctionData({ abi: artifact.abi, functionName, args: callArgs });
add(0, "Deploy FDO-DEMO with customer as initial holder", BigInt(fork.assetDeploymentGas), encodeDeployData({ abi: tokenArtifact.abi, bytecode: tokenArtifact.bytecode.object, args: [customer] }));
add(0, "Deploy Fundora vault with FDO-DEMO", BigInt(fork.deploymentGas), encodeDeployData({ abi: vaultArtifact.abi, bytecode: vaultArtifact.bytecode.object, args: [asset] }));
for (const id of [1n, 2n]) {
  add(1, `Create order ${id}`, have("Order created") + 30000n, call(vaultArtifact, "create", [terms]), vault);
  add(2, `Accept order ${id} terms`, have("Terms accepted"), call(vaultArtifact, "accept", [id, orderTerms(id)]), vault);
  add(2, `Approve exact funding amount for order ${id}`, 50000n, call(tokenArtifact, "approve", [vault, total]), asset);
  add(2, `Fund order ${id}`, have("Working capital released"), call(vaultArtifact, "fund", [id, orderTerms(id)]), vault);
  if (id === 1n) {
    add(1, "Submit delivery", have("Delivery submitted"), call(vaultArtifact, "submitDelivery", [id]), vault);
    add(2, "Accept delivery and settle using TapeOut", have("Protected settlement"), call(vaultArtifact, "execute", [id, 0, action(id, 0, 4, merchant)]), vault);
  } else {
    add(1, "Approve cancellation and refund using TapeOut", have("Protected refund"), call(vaultArtifact, "execute", [id, 1, action(id, 1, 3, customer)]), vault);
  }
}

const gasOracle = "0x420000000000000000000000000000000000000F";
const oracleAbi = parseAbi(["function getL1Fee(bytes) view returns (uint256)"]);
const operatorAbi = parseAbi(["function getOperatorFee(uint256) view returns (uint256)"]);
const rehearsed = process.env.FUNDORA_REHEARSE === "1";
const quotedPlans = rehearsed
  ? await rehearseMainnet({ rpcUrl: rpcUrls[0], block, plans, addresses, vault, asset, vaultAbi: vaultArtifact.abi })
  : plans;
const fees = await Promise.all(quotedPlans.map(async plan => {
  const serialized = serializeTransaction(plan.transaction);
  const [l1, operator] = await Promise.all([
    primary.readContract({ address: gasOracle, abi: oracleAbi, functionName: "getL1Fee", args: [serialized] }),
    primary.readContract({ address: gasOracle, abi: operatorAbi, functionName: "getOperatorFee", args: [plan.transaction.gas] }).catch(() => null),
  ]);
  return { ...plan, unsigned: serialized, l1, operator, ceiling: plan.transaction.gas * maxFeePerGas + l1 * 3n + (operator ?? 0n) * 3n };
}));

// Round recommended funding and the spending ceiling up to the next 0.00001 OKB.
const unit = 10_000_000_000_000n;
const wallets = [deployer, merchant, customer].map((address, index) => {
  const positions = fees.filter(plan => plan.actor === index);
  const ceiling = positions.reduce((sum, plan) => sum + plan.ceiling, 0n);
  const limit = ((ceiling + unit - 1n) / unit) * unit;
  return { name: ["fundora-deployer", "fundora-merchant", "fundora-customer"][index], address,
    balanceOKB: formatEther(balances[index]), nonce: primaryState.wallets[index].nonce, pendingNonce: primaryState.wallets[index].pendingNonce,
    estimatedCostOKB: formatEther(positions.reduce((sum, row) => sum + row.estimateGas * gasPrice + row.l1 + (row.operator ?? 0n), 0n)), gasEstimate: positions.reduce((sum, plan) => sum + plan.estimateGas, 0n),
    gasLimit: positions.reduce((sum, plan) => sum + plan.transaction.gas, 0n),
    spendingCeilingOKB: formatEther(limit), recommendedFundingOKB: formatEther(limit > balances[index] ? limit - balances[index] : 0n) };
});
const summary = { chainId: 196, quotedAtBlock: tip, quotedBlockHash: block.hash, gasQuotesWei: prices, rehearsal: rehearsed ? "actual actors on isolated mainnet fork" : "prior pinned fork measurements", processor, circuit: 1, expectedAsset: asset, expectedVault: vault,
  runtimeInput: { deadline, tokenPrecision: 6 }, maxFeePerGas, operatorFeeSupported: fees.every(row => row.operator !== null),
  wallets, totalSpendingCeilingOKB: formatEther(wallets.reduce((sum, wallet) => sum + parseEther(wallet.spendingCeilingOKB), 0n)) };
const json = (value) => JSON.stringify(value, (_, item) => typeof item === "bigint" ? item.toString() : item, 2);
const output = process.env.FUNDORA_PLAN_FILE || "artifacts/mainnet-unsigned.json";
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, json({ ...summary, bytecodeHash: { asset: keccak256(tokenArtifact.bytecode.object), vault: keccak256(vaultArtifact.bytecode.object) }, transactions: fees }) + "\n", { mode: 0o600 });
console.log(json(summary));
