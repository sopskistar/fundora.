# Fundora — X Layer TapeOut Accelerate submission copy

The official event page publishes **7 December 2026 at 23:59 UTC**, marked provisional. The [official form](https://forms.gle/EoDNbxQ65dev1wFd9) returned HTTP 401 when accessed. The sections below provide ready-to-paste copy based on the published participation instructions. Confirm field labels and character limits in the accessible form.

## Project name

Fundora

## One-line description

Fundora releases agreed working capital for Nigerian custom-order businesses and protects the rest of each payment until delivery or eligible cancellation.

## Product and problem

A tailor needs money to buy materials before sewing. A customer who pays everything upfront carries the risk of unfinished work. Reports from Port Harcourt and Lagos have documented late and unfinished custom work. Fundora gives both parties a single order link with the split, acceptance deadline and refund conditions fixed before funding.

Nigeria Info FM documented a Port Harcourt customer whose aso-ebi outfits were unfinished before a wedding trip. Pulse Nigeria reported Lagos consumer agency complaints involving delayed and abandoned artisan work. These reports describe specific complaints. [Nigeria Info FM](https://www.nigeriainfo.fm/port-harcourt/news/homepage/port-harcourt-residents-lament-poor-service-from-local-artisans/) · [Pulse Nigeria](https://www.pulse.ng/story/how-to-report-artisans-lascopa-lagos-2026112510530386803) · [Research notes](research.md)

## Solution and innovation

On an illustrative ₦100,000 outfit, the tailor gets ₦40,000 when the order is funded. The remaining ₦60,000 stays protected. Customer acceptance releases it to the tailor. Eligible cancellation returns only the protected ₦60,000. The vault commits each protected action to the exact order, actor, state, recipient and amount.

## Target and acquisition

Start with independent tailors receiving custom clothing orders through WhatsApp, Instagram and referrals in Port Harcourt, Lagos and Abuja. Recruit pilots through direct outreach, merchant communities, fashion schools and artisan associations. The order link creates a referral opportunity in a workflow merchants already use.

## Revenue and repeat use

Test a 0.5%–1% fee on completed orders and optional subscriptions for branded links, order management, reporting and teams. Merchants would pay if clearer deposits improve customer confidence or reduce payment administration. They return to get materials money and track repeat orders. Customers return for understandable terms and a receipt showing the actual outcome. Pricing and adoption are unvalidated.

## X Layer and TapeOut

The Fundora vault calls the existing Cerebr processor on X Layer chain 196. Circuit 1 evaluates authenticated caller authority and eligibility inputs derived from the current order. The vault requires a true circuit result and independently enforces all limits. It binds both outcomes to the accepted terms and prevents cross-order and replay use. Both outcomes executed on X Layer mainnet. Each closing receipt records the same positive Cerebr result and the exact protected payout or refund. Physical delivery is evaluated by the parties. [Evidence specification](tapeout-integration.md)

## Processor and circuit

`0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF`, circuit ID `1`.

## Fundora contract addresses

- Fundora vault — `0x2A35838CAbC3f3aC32E9A732Bd1021513acd7694`. [Deployment](https://www.okx.com/web3/explorer/xlayer/tx/0x618b20ecfd30f4f67dcae5dce4eac427e40cbec545f817b0526408d647efb1b4)
- FDO-DEMO — `0x4c77477C2d2B05B9b004b3E2fB7aEa8bE8c18f9A`. [Deployment](https://www.okx.com/web3/explorer/xlayer/tx/0x20b8c1c9f8dd39673fc3f8d4066861237b57a8550fec969199e25d941d7df37b)
- Successful order — 40,000 demo units upfront and 60,000 at delivery acceptance. [Funding](https://www.okx.com/web3/explorer/xlayer/tx/0xb3b1e5a70e4bad6bea1a7bbbb4a97133f66961e7a4c752f09ee50f99c1d573f9) · [TapeOut settlement](https://www.okx.com/web3/explorer/xlayer/tx/0x5087234f79b87bb4e6181fffe29082eb290dae90b747e3faf46a4f1912ed889c)
- Cancelled order — 40,000 demo units upfront and 60,000 refunded. [Funding](https://www.okx.com/web3/explorer/xlayer/tx/0xaa7cf6a16cf1b6e23a9d4f64d938ce8ab708efe8259089b916b604bd8a225505) · [TapeOut refund](https://www.okx.com/web3/explorer/xlayer/tx/0x2f04c9863bc0d873a9b8bc83bc9c07589fded5ec8247bc998040c4ded6c39cfd)

Both deployed contracts have a Sourcify exact match. [Fundora vault source](https://sourcify.dev/server/verify-ui/jobs/780fb569-2e93-4d20-b5c4-619b13a12a05) · [FDO-DEMO source](https://sourcify.dev/server/verify-ui/jobs/46e56e0a-709a-435e-982b-3f08d58e229f)

Verified liabilities after both outcomes: zero. [Full record](../evidence/mainnet.json)

## Public access and repository

Repository: [sopskistar/fundora.](https://github.com/sopskistar/fundora.)

Demo video (2 minutes 31 seconds with captions): [Watch on Fundora](https://fundora-one-iota.vercel.app/demo#watch) · [Direct MP4](https://fundora-one-iota.vercel.app/fundora-demo.mp4).

Production: [Fundora](https://fundora-one-iota.vercel.app) · [Interactive tutorial](https://fundora-one-iota.vercel.app/demo) · [Evidence](https://fundora-one-iota.vercel.app/evidence) · [Break Fundora](https://fundora-one-iota.vercel.app/break).

## Work completed during the event

Consumer and market research, the Fundora order state machine and demo asset, a verified TapeOut circuit integration, both mainnet payment outcomes, a mobile web workflow, an interactive tutorial and security evidence.

## Limitations and roadmap

The prototype uses nonredeemable demo units. NGN examples are illustrative. A regulated NGN pilot requires a licensed settlement partner, legal review, a consumer complaint and dispute process, security review, merchant onboarding and privacy safeguards.
