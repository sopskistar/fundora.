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

1. Run `bash scripts/create-wallets.sh` in an interactive terminal to create three distinct, encrypted Foundry keystores for the deployer, merchant and customer. Record only the public addresses. Verify each user-controlled unlock in its own terminal.
2. Build with Solidity 0.8.30 and locked dependencies. Run `node scripts/prepare-mainnet.mjs <deployer> <merchant> <customer>`. This read-only tool compares two official RPCs, verifies the processor truth table, predicts the contract addresses, and writes unsigned calldata and ceilings to an ignored artifacts file.
3. Reconfirm both predicted addresses, balances, deployed-bytecode inputs, signers, fee and nonce at approval. Each planned transfer has zero native value. All payment units are newly issued demo units, with no conversion or redemption. TapeOut charges no separate protocol fee for evaluations.
4. Obtain one explicit spending authorization before signing and sending. Use secure Cast keystore prompts, with no password flags, variables or files. Re-estimate each action against current chain state and skip any call over its limit.
5. Sign and confirm deployment of DemoAsset to the customer and the Fundora vault bound to that asset. Compare the bytecode and constructor configuration with the compiler artifact, publish verification where available, and verify receipts via two RPCs.
6. Run both demo orders with the approved separate wallets. Capture assets, logs, events, liability, gas, commitments, block and explorer URLs. Publish only confirmed mainnet receipts. Add the intended chain, RPC, Fundora address, demo asset address and deployment block to the Vercel production environment. Run the production smoke checks.
7. Document the pushed source commit and the Vercel deployment source. Verify the homepage, demo, evidence and order routes with a public browser.

No mainnet Fundora deployment exists in the recorded fork evidence. The organizer form is linked from the event page and currently requires accessible organizer form permissions.

### Funding rehearsal

A read-only placeholder-address rehearsal at X Layer block **77889236** used a max fee of **60,000,003 wei per gas** and a 25% gas-limit buffer. The estimate uses measured fork transactions, with additional headroom for order creation. Wallet-specific balance queries and nonce-derived deployment targets are pending until the three dedicated addresses have been verified.

| Role | Planned actions | Estimated gas | Gas ceiling | Preliminary OKB ceiling |
|---|---|---:|---:|---:|
| Deployer | Demo asset and vault deployment | 2,696,083 | 3,370,104 | 0.00021 |
| Merchant | Two creation transactions, delivery and merchant-approved cancellation | 754,471 | 943,090 | 0.00006 |
| Customer | Two acceptances, two approvals, two funding transactions and delivery settlement | 595,365 | 744,208 | 0.00005 |

Total preliminary ceiling **0.00032 OKB**. The output from the real-wallet run determines recommended funding after each verified balance is subtracted. The initial demo units are minted to the customer by the deployment. Settlement and cancellation evaluate the existing circuit without a separate TapeOut fee.

### Rehearsed transaction plan and local signing

Run the unsigned planner with `FUNDORA_REHEARSE=1` and point `FUNDORA_ANVIL` at the installed Anvil binary. The planner checks both official RPCs for a common block, current wallet balances and nonces, and the configured TapeOut circuit. It executes the full 13-step plan only inside a temporary, loopback-bound fork to measure gas and test both outcomes. The generated plan is saved to `artifacts/mainnet-unsigned.json`, which Git ignores.

After funding and approval, use the checksum supplied with the spending request:

```bash
cd /home/sopski/projects/fundora
node scripts/sign-mainnet.mjs artifacts/mainnet-unsigned.json <approved-sha256> --check
node scripts/sign-mainnet.mjs artifacts/mainnet-unsigned.json <approved-sha256> 1
```

The second command opens Cast's hidden keystore password prompt and signs just step 1 locally. The script validates the recovered signer and stores the signed transaction outside the repository under `~/.foundry/fundora-signed/<approved-sha256>/`. Only the public transaction hash is printed. Continue in plan order after verifying each preceding public receipt. Funding, nonces and fees need a fresh read before the first broadcast. If they differ in a way that invalidates the approved plan or its spending ceiling, generate and review a new plan.

### Mainnet execution checkpoint

The approved plan checksum is `0fb639781c2b9c87ec870e9cfb11e2a5f06b0322937d68a8bb84f6ce0593bc5d`. It authorizes 13 transactions and an aggregate ceiling of 0.00032 OKB. The runtime-generated receipt log is `artifacts/mainnet-confirmed.json`.

1. FDO-DEMO deployed to `0x4c77477C2d2B05B9b004b3E2fB7aEa8bE8c18f9A` at block 77906513. Both official RPCs confirmed the receipt. Runtime bytecode and the initial supply to the approved customer matched the prepared plan. [Mainnet receipt](https://www.okx.com/web3/explorer/xlayer/tx/0x20b8c1c9f8dd39673fc3f8d4066861237b57a8550fec969199e25d941d7df37b) · [Sourcify exact match](https://sourcify.dev/server/verify-ui/jobs/46e56e0a-709a-435e-982b-3f08d58e229f)

For offline batch signing, run the signing command for each remaining step in ascending order with the same checksum. Each step uses the encrypted keystore associated with its approved sender and stores its raw transaction outside the repository. After the user confirms the batch is complete, run the broadcaster with `FUNDORA_SIGNED_ONLY=1` and the range `2 13`. It verifies the complete batch before sending anything, reconciles the existing step 1 receipt, checks live fees and nonces, and verifies each dependent receipt against both official RPCs before advancing.

2. The Fundora vault deployed to `0x2A35838CAbC3f3aC32E9A732Bd1021513acd7694` at block 77907676. Both official RPCs confirmed the runtime and contract configuration. [Deployment receipt](https://www.okx.com/web3/explorer/xlayer/tx/0x618b20ecfd30f4f67dcae5dce4eac427e40cbec545f817b0526408d647efb1b4)
3. The successful order completed in block 77907722. The cancelled order completed in block 77907761. All 13 signed transactions succeeded and the vault liability ended at zero. [TapeOut settlement](https://www.okx.com/web3/explorer/xlayer/tx/0x5087234f79b87bb4e6181fffe29082eb290dae90b747e3faf46a4f1912ed889c) · [TapeOut refund](https://www.okx.com/web3/explorer/xlayer/tx/0x2f04c9863bc0d873a9b8bc83bc9c07589fded5ec8247bc998040c4ded6c39cfd)

Both deployed contracts have a Sourcify exact match. [Fundora vault source](https://sourcify.dev/server/verify-ui/jobs/780fb569-2e93-4d20-b5c4-619b13a12a05) · [FDO-DEMO source](https://sourcify.dev/server/verify-ui/jobs/46e56e0a-709a-435e-982b-3f08d58e229f)
