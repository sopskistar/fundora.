# Fundora

**Pay part upfront. Keep the rest protected until delivery.**

Fundora is working-capital-aware programmable escrow for Nigerian custom-order businesses. A tailor can buy materials with the agreed upfront portion. The rest stays protected until the customer accepts delivery or the order qualifies for a refund.

[Live application](https://fundora-one-iota.vercel.app) · [Interactive demo](https://fundora-one-iota.vercel.app/demo) · [Break Fundora](https://fundora-one-iota.vercel.app/break) · [Evidence](https://fundora-one-iota.vercel.app/evidence) · [Submission copy](docs/submission.md)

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

Fundora evaluates Cerebr circuit **#1** at **`0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF`**. The order contract derives two pins from the signed caller and the current order. It requires the exact positive result and enforces the amount, state, recipient and accounting itself. Both payout paths passed on an X Layer mainnet fork pinned to block **77885023**. [Integration](docs/tapeout-integration.md) · [Architecture diagram](docs/architecture.md)

## Verification

| Check | Evidence |
|---|---|
| Settlement and cancellation | Two canonical on-fork outcomes, correct recipient and zero remaining liability |
| Local contract | 16 tests and 256 fuzz cases |
| Genuine circuit | Two Foundry tests against the authentic Cerebr implementation on a pinned X Layer fork |
| Negative paths | 14 observed fork rejections and a separate fee-on-transfer fixture |
| Public deployment | See the [deployment record](docs/deployment.md) |

[Receipts, balances and observed errors](evidence/fork.json) · [Test report](docs/test-evidence.md) · [Security model](docs/security-model.md)

## Run locally

Requires Node.js 24, npm and Foundry.

```bash
npm ci
npm run dev
```

The simulator and recorded evidence need no wallet. Use the [isolated fork setup](docs/deployment.md) to enable actual contract interactions locally. See [the environment example](.env.example) for public chain, RPC, vault, asset and event start block configuration. Keep secrets and signer material outside this repository.

## Event work and limitations

Built during X Layer TapeOut Accelerate. The vault, genuine fork integration, merchant and customer workflow, public tutorial, receipt view and security checks are event work. Fundora has no NGN settlement service, professional arbitration or independent smart-contract audit. [Roadmap](docs/build-plan.md) · [Submission copy](docs/submission.md)

MIT © original contributors. Editorial photograph and font attributions are in the [research notes](docs/research.md), [DM Sans license](public/dm-sans-license.txt) and [Instrument Serif license](public/instrument-serif-license.txt).
