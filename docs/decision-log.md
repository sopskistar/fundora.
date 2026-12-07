# Decision log

| Decision | Reason |
|---|---|
| One fixed ERC-20 deployment and exact transfers | Minimize accounting variants and keep the demo free of redeemable assets. |
| Pay the merchant atomically with funding | Reduces wallet steps and eliminates duplicate upfront claims. |
| Signed wallet transaction plus state-bound action commitment | Binds authenticated human approval to the exact financial action and keeps externally supplied bytes from driving the circuit. |
| Use Cerebr #1 without deploying a processor | Its live AND truth table and simple gas-bounded ABI fit a two-condition authorization predicate. |
| Keep timeout refunds independent of TapeOut | A third-party processor failure must not permanently lock the customer’s protected allocation. |
| Prototype binary dispute outcome | Bounded scope and predetermined recipients. Disclose the named resolver’s discretion. |
| Store short terms on-chain for the prototype | View the exact accepted terms from a shared link without depending on a mutable database. |
| Use direct read-only receipt checks plus a fork snapshot | Chain state remains authoritative. Historical fork evidence stays viewable during RPC interruptions. |
