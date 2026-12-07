# TapeOut integration

Mainnet network information: X Layer chain 196, gas asset OKB, RPCs `https://rpc.xlayer.tech` and `https://xlayerrpc.okx.com`. Current official testnet chain ID is 1952. Fundora’s vault and both canonical payout paths have verified receipts on chain 196. A separate fork suite reproduces the underlying checks. [OKX network information](https://web3.okx.com/onchainos/dev-docs/xlayer/developer/build-on-xlayer/network-information)

Processor: `0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF`
Circuit: Cerebr #1, two NAND gates forming AND.
ABI: `circuitInfo(uint256)(uint32,uint32,uint32,uint32)`, `netlist(uint256)(bytes)`, `eval(uint256,bytes)(bytes)`.

| Parameter | Observed |
|---|---|
| Input / output / state / gates | 2 / 1 / 0 / 2 |
| Netlist | `0x0000000300000200000004000004` |
| Bit packing | Least significant bit first |
| Inputs 00, 01, 02, 03 | Outputs 00, 00, 00, 01 |
| View execution | No protocol payment or circuit mint. In a transaction, execution consumes gas. |
| Initial verification | Live X Layer RPC and fork tests pinned to block 77885023 |

The successful delivery transaction at block 77907722 and the refund transaction at block 77907761 each emitted a positive `TapeOutDecision` for the exact order commitment. The two official RPCs agreed on the receipts. [Settlement on X Layer](https://www.okx.com/web3/explorer/xlayer/tx/0x5087234f79b87bb4e6181fffe29082eb290dae90b747e3faf46a4f1912ed889c) · [Refund on X Layer](https://www.okx.com/web3/explorer/xlayer/tx/0x2f04c9863bc0d873a9b8bc83bc9c07589fded5ec8247bc998040c4ded6c39cfd)

The vault derives pin 0 from the caller’s relationship to the order, and pin 1 from its state and applicable deadlines. It performs a gas-bounded static call to the immutable address and requires the exact ABI encoding of one byte `0x01` to proceed with customer acceptance, merchant cancellation or dispute resolution. It independently enforces caller and state restrictions, fixed recipients and amount conservation. An independent timeout refund remains available if the processor becomes unavailable.

The wallet’s signed transaction binds the action commitment to chain, vault address, order ID, accepted terms, action, current state, dispute timer, recipient and exact protected amount. Terms include the asset and deadlines. The EVM account nonce and terminal state prevent duplicate execution. A prior action digest fails after state changes and cannot be used on another order. The circuit receives policy booleans, not hashes, signatures or claims of off-chain delivery verification.

The original Cerebr processor is upgradeable. Changed semantics can block decisions, though the local vault continues to enforce permissions and accounting. An operational deployment must continuously monitor the code and behaviour and retain the timeout route.

[Cerebr integration specification](https://github.com/NetLayerLabs/Cerebr/blob/main/TAPEOUT.md), [TapeOut TAP-02](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-02.md), [Cerebr on X Layer](https://www.okx.com/web3/explorer/xlayer/address/0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF)
