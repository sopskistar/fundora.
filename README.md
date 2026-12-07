# Fundora

**Pay part upfront. Keep the rest protected until delivery.**

Fundora is working-capital-aware programmable escrow for Nigerian custom-order businesses. A tailor can buy materials with the agreed upfront portion. The rest stays protected until the customer accepts delivery or the order qualifies for a refund.

[Live application](https://fundora-one-iota.vercel.app) · [Watch demo](https://fundora-one-iota.vercel.app/demo#watch) · [Interactive demo](https://fundora-one-iota.vercel.app/demo) · [Break Fundora](https://fundora-one-iota.vercel.app/break) · [Evidence](https://fundora-one-iota.vercel.app/evidence) · [Submission copy](docs/submission.md)

![Fundora homepage on the public release](public/fundora-screenshot.webp)

## A ₦100,000 custom outfit

| | Funded | Successful delivery | Eligible cancellation |
|---|---:|---:|---:|
| Tailor receives | ₦40,000 | ₦100,000 in total | ₦40,000 in total |
| Remaining protected | ₦60,000 | ₦0 | ₦0 |
| Customer receives back | ₦0 | ₦0 | ₦60,000 |

The previously released ₦40,000 is not automatically recoverable. The delivery date, acceptance conditions and cancellation terms are agreed before funding. This naira example is illustrative. The contract prototype uses nonredeemable FDO-DEMO units.

## The problem

In July 2025, Nigeria Info FM reported that a Port Harcourt customer paid for aso-ebi outfits that remained unfinished ahead of a wedding trip. In November 2026, Pulse Nigeria reported complaints involving delayed and abandoned artisan work received by the Lagos consumer protection agency. Small businesses still need the money for inputs before they can deliver. [Research and competitors](docs/research.md)

## How it works

The merchant creates an order and sends a link. The customer reviews and accepts the exact terms, then funds the order. Funding atomically releases the agreed advance and reserves the rest. The merchant submits delivery and the customer decides whether to accept it. An eligible cancellation returns the protected amount. If an optional agreed resolver is named, a bounded dispute holds the protected amount until a decision or customer timeout.

Fundora starts with independent tailors receiving orders through WhatsApp, Instagram and referrals in Port Harcourt, Lagos and Abuja. Acquisition starts through direct outreach, fashion schools and artisan communities. The proposed model is a 0.5%–1% completed-order fee, subject to validation and regulatory review, plus subscriptions for repeat merchants who need reporting and branded order management. No live fees are charged in the prototype.

## X Layer and TapeOut

Fundora evaluates Cerebr circuit **#1** at **`0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF`**. The order contract derives two pins from the signed caller and the current order. It requires the exact positive result and enforces the amount, state, recipient and accounting itself. Both protected payout paths executed on **X Layer mainnet (196)**. The closing receipts each show circuit input `0x03` and output `0x01`. [Integration](docs/tapeout-integration.md) · [Architecture diagram](docs/architecture.md)

## X Layer mainnet proof

| Contract | Address | Deployment |
|---|---|---|
| Fundora vault | `0x2A35838CAbC3f3aC32E9A732Bd1021513acd7694` | [Block 77907676](https://www.okx.com/web3/explorer/xlayer/tx/0x618b20ecfd30f4f67dcae5dce4eac427e40cbec545f817b0526408d647efb1b4) |
| FDO-DEMO asset | `0x4c77477C2d2B05B9b004b3E2fB7aEa8bE8c18f9A` | [Block 77906513](https://www.okx.com/web3/explorer/xlayer/tx/0x20b8c1c9f8dd39673fc3f8d4066861237b57a8550fec969199e25d941d7df37b) |

| Order | Funded | Released upfront | Settled to merchant | Refunded to customer | Still protected |
|---|---:|---:|---:|---:|---:|
| [Order 1](https://fundora-one-iota.vercel.app/order/1) · delivered | 100,000 | 40,000 | 60,000 | 0 | 0 |
| [Order 2](https://fundora-one-iota.vercel.app/order/2) · cancelled | 100,000 | 40,000 | 0 | 60,000 | 0 |

Amounts in this table are nonredeemable FDO-DEMO units. All 13 successful receipts were cross-checked on both official X Layer RPCs. [Order 1 funding](https://www.okx.com/web3/explorer/xlayer/tx/0xb3b1e5a70e4bad6bea1a7bbbb4a97133f66961e7a4c752f09ee50f99c1d573f9) · [TapeOut settlement](https://www.okx.com/web3/explorer/xlayer/tx/0x5087234f79b87bb4e6181fffe29082eb290dae90b747e3faf46a4f1912ed889c) · [Order 2 funding](https://www.okx.com/web3/explorer/xlayer/tx/0xaa7cf6a16cf1b6e23a9d4f64d938ce8ab708efe8259089b916b604bd8a225505) · [TapeOut refund](https://www.okx.com/web3/explorer/xlayer/tx/0x2f04c9863bc0d873a9b8bc83bc9c07589fded5ec8247bc998040c4ded6c39cfd)

Both deployed contracts have a Sourcify exact match. [Fundora vault source](https://sourcify.dev/server/verify-ui/jobs/780fb569-2e93-4d20-b5c4-619b13a12a05) · [FDO-DEMO source](https://sourcify.dev/server/verify-ui/jobs/46e56e0a-709a-435e-982b-3f08d58e229f)

![Confirmed mainnet settlement in the Fundora application](public/fundora-mainnet-receipt.webp)

## Verification

| Check | Evidence |
|---|---|
| Settlement and cancellation | Both canonical orders confirmed on X Layer mainnet, with the correct recipients and zero remaining liability |
| Local contract | 16 tests and 256 fuzz cases |
| Genuine circuit | Two Foundry tests against the authentic Cerebr implementation on a pinned X Layer fork |
| Negative paths | Read-only rejections on the deployed vault, 14 observed fork rejections, and a separate fee-on-transfer fixture |
| Public deployment | See the [deployment record](docs/deployment.md) |

[Mainnet receipts, balances and observed errors](evidence/mainnet.json) · [Test report](docs/test-evidence.md) · [Security model](docs/security-model.md)

## Run locally

Requires Node.js 24, npm and Foundry.

```bash
npm ci
npm run dev
```

The simulator and recorded evidence need no wallet. Use the [isolated fork setup](docs/deployment.md) to enable actual contract interactions locally. See [the environment example](.env.example) for public chain, RPC, vault, asset and event start block configuration. Keep secrets and signer material outside this repository.

## Event work and limitations

Built during X Layer TapeOut Accelerate. The vault, verified X Layer mainnet integration, merchant and customer workflow, public tutorial, receipt view and security checks are event work. Fundora has no NGN settlement service, professional arbitration or independent smart-contract audit. [Roadmap](docs/build-plan.md) · [Submission copy](docs/submission.md)

MIT © original contributors. Editorial photograph and font attributions are in the [research notes](docs/research.md), [DM Sans license](public/dm-sans-license.txt) and [Instrument Serif license](public/instrument-serif-license.txt).
