# Architecture

Next.js provides a public simulator, merchant form, shared order link and receipts. A connected wallet signs via injected EIP-1193 only when needed. Viem reads contract state and simulates a transaction before handing it to the wallet. Confirmed receipts drive status messages. No off-chain database controls balances.

```mermaid
flowchart LR
    M[Merchant wallet] -->|Create and report delivery| V[Fundora vault]
    C[Customer wallet] -->|Accept terms and fund| V
    V -->|Release agreed upfront amount| M
    V -->|Evaluate role and eligibility pins| T[Cerebr circuit 1]
    T -->|One-bit policy decision| V
    V -->|Protected balance on accepted delivery| M
    V -->|Protected balance on cancellation| C
    UI[Fundora application] -->|Read state and receipts| X[X Layer RPC]
    X --> V
```

The vault binds one asset and reads an immutable decimal precision. Two separate payments emerge from one exact funding transaction: the merchant advance and the balance held as order liability. The demo ERC-20 issues 10 million nonredeemable FDO-DEMO units to the designated initial holder. The vault has no upgrade, owner, fee or discretionary withdrawal path.

| State | Permitted transitions |
|---|---|
| Created | Customer accepts the exact terms before the deadline. |
| Accepted | Customer can fund before the deadline. Receipt atomically pays the upfront allocation. |
| Funded | Merchant can report delivery by the deadline. Merchant can approve cancellation. Either party can dispute if a resolver is named and review remains open. |
| Delivery submitted | Customer can accept before review ends. Merchant can approve cancellation. Either party may dispute under agreed terms. |
| Disputed | Named resolver has seven days to select the merchant or customer as recipient of the whole protected amount. |
| Funded, delivery submitted, disputed after the applicable window | Customer may claim the timeout refund. |
| Completed or cancelled | Terminal. |

Delivery submission is allowed at the deadline, and customer acceptance stops strictly at the end of review. Delivery cannot reset that deadline. Unfunded expired drafts have no liabilities. The amount held always belongs to its specific order.

Public order details include short service and acceptance text. Deployment UI cautions users to leave sensitive details outside public fields. Future private records require a consent and retention model plus hash verification.
