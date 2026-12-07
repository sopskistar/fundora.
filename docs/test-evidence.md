# Test evidence

| Layer | Command or artifact | Result |
|---|---|---|
| Solidity compiler | `forge build`, Solidity 0.8.30 | Compiled the vault and demo asset. |
| Local contract | `forge test --match-contract FundoraTest` | 16 tests; integer accounting fuzzed across 256 generated allocations. |
| X Layer fork | `forge test --match-contract TapeOutForkTest --fork-url https://rpc.xlayer.tech --fork-block-number 77885023 -vv` | Two tests passed using the authentic Cerebr implementation. Both outcomes, wrong caller and replay were checked. |
| Canonical receipts and lab | `node scripts/fork-evidence.mjs` | Nine confirmed order transactions and 14 observed read-only rejections. |
| Fee-token handling | [Foundry result](../evidence/local-tests.json) | Observed exact-transfer rejection and verified that the order remained accepted with no balance changes. |
| Dependency audit | `npm audit` | Zero advisories after removing the unused JavaScript compiler. Recheck after dependency changes. |

## Reproduce

Use the [fork setup](deployment.md). The fork snapshot in [fork.json](../evidence/fork.json) includes transactions, gas, observed accounting and rejection reasons. Use `FUNDORA_BROWSER_FORK=http://127.0.0.1:8556 npm run test:browser` with the app running. Browser tests use distinct unlocked Anvil accounts with an injected EIP-1193 fixture. Real mobile wallet extension behavior depends on the wallet browser.

## Demo-unit conservation

| Order | Funded | Upfront | Settled | Refunded | Still protected |
|---|---:|---:|---:|---:|---:|
| Successful delivery | 100,000 | 40,000 | 60,000 | 0 | 0 |
| Merchant-approved cancellation | 100,000 | 40,000 | 0 | 60,000 | 0 |

These are FDO-DEMO units on a local fork. They have no conversion or redemption rights. No independent security audit has been performed.
