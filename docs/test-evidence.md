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

## Browser QA

Playwright Chromium reported **11 passing tests** against the production-built app. The suite covered both wallet roles on the isolated fork, confirmation and final receipts, simulator outcomes, wallet-unavailable and RPC-unavailable states, invalid order routes, scrolling, a live-moving receipt strip and reduced motion. Responsive screenshots were captured at 1920, 1440, 1280, 768 and 390 CSS pixels. The initial dev-mode run overlapped a restart. The production-mode rerun produced a complete report.

The pre-mainnet Vercel release returned HTTP 200 and showed the expected unconfigured evidence state. ESLint, TypeScript, Foundry formatting and the npm audit passed.

Both reproducible fork cases also passed through `https://xlayerrpc.okx.com` at the same pinned block. The unsigned rehearsal cross-checked the current processor bytecode, netlist, truth table, fee quote and placeholder address balances across both official endpoints.


## Public mainnet

The exact signed plan completed on X Layer mainnet. Both official RPCs agreed on every receipt. The two payout receipts, at blocks 77907722 and 77907761, recorded a positive TapeOut decision and the expected 60,000-unit movement. Both orders conserved principal and the aggregate protected liability ended at zero. [Public evidence archive](../evidence/mainnet.json)

Six additional read-only checks against the deployed vault matched across both official RPCs. The checks covered role authorization, review windows, replay, cross-order reuse and duplicate refunds. The archive records each block and result.

The public browser suite passed all nine checks on the mainnet production release, including the calculator, scroll-driven product flow, receipt motion, both tutorial outcomes, evidence fallbacks, reduced motion, and all five target widths. Both wallet roles were checked in a production smoke test with read-only wallet fixtures. Mainnet order writes were performed through the separately approved Cast plan. The live evidence endpoint uses the official RPC’s supported recent-block window and retains the archived public receipts.
