import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { createPublicClient, http, parseEventLogs, toHex } from "viem";

export async function rehearseMainnet({ rpcUrl, block, plans, addresses, vault, asset, vaultAbi }) {
  const probe = createServer();
  const port = await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const selected = probe.address().port;
      probe.close(error => error ? reject(error) : resolve(selected));
    });
  });
  const anvil = spawn(process.env.FUNDORA_ANVIL || "anvil", [
    "--host", "127.0.0.1", "--port", String(port), "--chain-id", "196",
    "--fork-url", rpcUrl, "--fork-block-number", block.number.toString(), "--no-mining", "--silent",
  ], { stdio: "ignore" });
  // Handle a failed spawn before the polling interval completes.
  let spawnError;
  anvil.on("error", error => { spawnError = error; });
  const client = createPublicClient({ transport: http(`http://127.0.0.1:${port}`, { retryCount: 0, timeout: 15000 }) });

  try {
    let version = "";
    for (let attempt = 0; attempt < 100 && !version && !spawnError && anvil.exitCode === null; attempt++) {
      try { version = await client.request({ method: "web3_clientVersion" }); }
      catch { await delay(150); }
    }
    if (!/^anvil\b/i.test(version) || await client.getChainId() !== 196
      || (await client.getBlock({ blockNumber: block.number })).hash !== block.hash) {
      throw new Error("Could not validate the isolated Anvil fork.", { cause: spawnError });
    }
    for (const address of addresses) {
      await client.request({ method: "anvil_setBalance", params: [address, toHex(10n ** 18n)] });
      await client.request({ method: "anvil_impersonateAccount", params: [address] });
    }

    const measured = [];
    let circuitDecisions = 0;
    for (const plan of plans) {
      const { transaction } = plan;
      const request = { from: plan.from, to: transaction.to, data: transaction.data,
        value: "0x0", nonce: toHex(transaction.nonce), maxFeePerGas: toHex(transaction.maxFeePerGas),
        maxPriorityFeePerGas: toHex(transaction.maxPriorityFeePerGas), type: "0x2" };
      const estimate = BigInt(await client.request({ method: "eth_estimateGas", params: [request] }));
      const gas = (estimate * 125n + 99n) / 100n;
      await client.request({ method: "anvil_setNextBlockBaseFeePerGas", params: [toHex(block.baseFeePerGas ?? 0n)] });
      const hash = await client.request({ method: "eth_sendTransaction", params: [{ ...request, gas: toHex(gas) }] });
      await client.request({ method: "anvil_mine", params: ["0x1"] });
      const receipt = await client.getTransactionReceipt({ hash }).catch(error => {
        throw new Error(`Local receipt missing after mining: ${plan.label}`, { cause: error });
      });
      if (receipt.status !== "success") throw new Error(`Fork rehearsal reverted: ${plan.label}`);
      if (!transaction.to) {
        const expected = measured.length === 0 ? asset : vault;
        if (receipt.contractAddress?.toLowerCase() !== expected.toLowerCase()) throw new Error("Deployment address did not match the plan.");
      }
      const decisions = parseEventLogs({ abi: vaultAbi, logs: receipt.logs, eventName: "TapeOutDecision", strict: true });
      circuitDecisions += decisions.filter(event => event.address.toLowerCase() === vault.toLowerCase() &&
        event.args.input === 3 && event.args.output === "0x01").length;
      measured.push({ ...plan, estimateGas: estimate, rehearsalGasUsed: receipt.gasUsed, transaction: { ...transaction, gas } });
    }
    if (circuitDecisions !== 2) throw new Error("Expected two positive TapeOut decisions in the rehearsal.");
    const [first, second, liability] = await Promise.all([
      client.readContract({ address: vault, abi: vaultAbi, functionName: "getOrder", args: [1n] }),
      client.readContract({ address: vault, abi: vaultAbi, functionName: "getOrder", args: [2n] }),
      client.readContract({ address: vault, abi: vaultAbi, functionName: "liability" }),
    ]);
    if (first.status !== 6 || second.status !== 7 || liability !== 0n ||
      first.released !== 40_000_000_000n || first.settled !== 60_000_000_000n || first.refunded !== 0n ||
      second.released !== 40_000_000_000n || second.settled !== 0n || second.refunded !== 60_000_000_000n) {
      throw new Error("The fork order state or amounts did not match the authorized plan.");
    }
    return measured;
  } finally {
    anvil.kill();
  }
}
