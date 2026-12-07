import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { isAddressEqual, keccak256, parseSignature, parseTransaction, recoverTransactionAddress, serializeTransaction } from "viem";

const [file, expectedChecksum, step] = process.argv.slice(2);
if (!file || !/^[0-9a-f]{64}$/.test(expectedChecksum || "") || !/^(--check|[1-9][0-9]*)$/.test(step || "")) {
  throw new Error("Usage: node scripts/sign-mainnet.mjs <unsigned-plan.json> <sha256> <step-number|--check>");
}
const bytes = readFileSync(file);
const checksum = createHash("sha256").update(bytes).digest("hex");
if (checksum !== expectedChecksum) throw new Error("Plan checksum differs from the approved plan.");
const plan = JSON.parse(bytes.toString());
if (plan.chainId !== 196 || plan.transactions.length !== 13 || plan.rehearsal !== "actual actors on isolated mainnet fork") {
  throw new Error("Expected the rehearsed 13-step X Layer mainnet plan.");
}
if (Number(plan.runtimeInput.deadline) <= Date.now() / 1000 + 300) throw new Error("The order deadline is too close. Review a fresh plan.");
const walletNames = ["fundora-deployer", "fundora-merchant", "fundora-customer"];
const entries = plan.transactions.map(row => {
  const parsed = parseTransaction(row.unsigned);
  const wallet = plan.wallets[row.actor];
  const account = walletNames[row.actor];
  if (!account || account !== wallet.name || !isAddressEqual(row.from, wallet.address) ||
      parsed.type !== "eip1559" || parsed.chainId !== 196 || parsed.r || parsed.s ||
      (parsed.value ?? 0n) !== 0n || parsed.data !== row.transaction.data ||
      parsed.to?.toLowerCase() !== row.transaction.to?.toLowerCase() ||
      (parsed.nonce ?? 0) !== row.transaction.nonce || parsed.gas !== BigInt(row.transaction.gas) ||
      parsed.maxFeePerGas !== BigInt(row.transaction.maxFeePerGas) ||
      parsed.maxPriorityFeePerGas !== BigInt(row.transaction.maxPriorityFeePerGas) ||
      serializeTransaction(parsed) !== row.unsigned) throw new Error("Unsigned encoding or wallet metadata differs from the plan.");
  return { account, parsed, row };
});

if (step === "--check") {
  console.log(`Validated ${entries.length} unsigned X Layer mainnet transactions. Plan SHA-256 ${checksum}.`);
  process.exit(0);
}

if (!process.stdin.isTTY || !process.stderr.isTTY) throw new Error("Run from your interactive Ubuntu terminal for the hidden Cast password prompt.");
const entry = entries[Number(step) - 1];
if (!entry) throw new Error("Step is outside the approved transaction list.");
const dir = join(homedir(), ".foundry", "fundora-signed", checksum);
mkdirSync(dir, { recursive: true, mode: 0o700 });
const keystore = join(homedir(), ".foundry", "keystores", entry.account);
const info = lstatSync(keystore);
if (!info.isFile() || (info.mode & 0o777) !== 0o600) throw new Error("Expected a regular keystore file with permissions 0600.");

const digest = keccak256(entry.row.unsigned);
const env = { ...process.env };
for (const key of ["ETH_PASSWORD", "ETH_PASSWORD_FILE", "CAST_PASSWORD", "ETH_KEYSTORE_ACCOUNT", "ETH_FROM"]) delete env[key];
console.error(`Step ${step}: ${entry.row.label} | ${entry.account} | nonce ${entry.row.transaction.nonce}`);
const cast = process.env.FUNDORA_CAST || join(homedir(), ".foundry", "bin", "cast");
const result = spawnSync(cast, ["wallet", "sign", "--no-hash", "--keystore", keystore, digest], {
  stdio: ["inherit", "pipe", "inherit"], encoding: "utf8", env,
});
if (result.status !== 0) throw new Error("Cast could not sign the transaction digest.", { cause: result.error });
const signature = result.stdout.trim();
if (!/^0x[0-9a-f]{130}$/i.test(signature)) throw new Error("Cast did not return a standard 65-byte Ethereum signature.");
const raw = serializeTransaction(entry.parsed, parseSignature(signature));
if (!isAddressEqual(await recoverTransactionAddress({ serializedTransaction: raw }), entry.row.from)) {
  throw new Error("The unlocked keystore does not match the approved sender.");
}
writeFileSync(join(dir, `step-${step}.raw`), raw + "\n", { mode: 0o600, flag: "wx" });
console.log(`Signed locally. Step ${step} transaction hash ${keccak256(raw)}.`);
