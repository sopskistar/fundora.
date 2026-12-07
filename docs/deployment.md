# Deploying Fundora

Production URL: [fundora-one-iota.vercel.app](https://fundora-one-iota.vercel.app). The public deployment serves the simulator, research, recorded fork evidence and security lab. It requires no RPC keys. The public merchant transaction UI enables itself only when the isolated demo asset and vault are configured. Never point the site at a fork RPC or use fork addresses on a public production environment.

## Isolated X Layer mainnet fork

Install Foundry and npm dependencies. Run the processes in separate terminals.

```bash
forge build
anvil --fork-url https://rpc.xlayer.tech --fork-block-number 77885023 --chain-id 196 --host 127.0.0.1 --port 8556 --silent
node scripts/fork-evidence.mjs
npm run dev -- --port 3030
```

The script requires a loopback Anvil chain, writes an ignored `.env.local`, and captures verified receipts and read-only checks. Start with a fresh local fork for the recorded order IDs. Local test accounts are unsafe for public chains. Re-running on an already used fork changes the local addresses and receipts.

## Protected mainnet demo release

1. Use distinct, encrypted Foundry keystores for the deployer, merchant and customer. Record only the public addresses. Verify each user-controlled unlock in its own terminal.
2. Build with Solidity 0.8.30 and locked dependencies. Run `node scripts/prepare-mainnet.mjs <deployer> <merchant> <customer>`. This read-only tool compares two official RPCs, verifies the processor truth table, predicts the contract addresses, and writes unsigned calldata and ceilings to an ignored artifacts file.
3. Reconfirm both predicted addresses, balances, deployed-bytecode inputs, signers, fee and nonce at approval. Each planned transfer has zero native value. All payment units are newly issued demo units, with no conversion or redemption. TapeOut charges no separate protocol fee for evaluations.
4. Obtain one explicit spending authorization before signing and sending. Use secure Cast keystore prompts, with no password flags, variables or files. Re-estimate each action against current chain state and skip any call over its limit.
5. Sign and confirm deployment of DemoAsset to the customer and the Fundora vault bound to that asset. Compare the bytecode and constructor configuration with the compiler artifact, publish verification where available, and verify receipts via two RPCs.
6. Run both demo orders with the approved separate wallets. Capture assets, logs, events, liability, gas, commitments, block and explorer URLs. Publish only confirmed mainnet receipts. Add the intended chain, RPC, Fundora address, demo asset address and deployment block to the Vercel production environment. Run the production smoke checks.
7. Document the pushed source commit and the Vercel deployment source. Verify the homepage, demo, evidence and order routes with a public browser.

No mainnet Fundora deployment exists in the recorded fork evidence. The organizer form is linked from the event page and currently requires accessible organizer form permissions.
