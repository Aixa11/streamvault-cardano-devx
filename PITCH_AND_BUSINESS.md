# StreamVault — Value Proposition, Business Model & Q&A Playbook

## 1. Value Proposition & Real-World Problem

Recurring payouts, contributor vesting, and milestone-based allocations often force a trade-off between **upfront trust/risk** (paying full amounts early) and **operational friction** (manual disbursements, ambiguous state, or ad-hoc disputes).

StreamVault turns linear vesting and streaming into **verifiable eUTxO state transitions** on Cardano (Plutus V3):

- **Cliff & Linear Vesting:** Prevents premature extraction before `cliff_time` and scales earned funds deterministically between `start_time` and `end_time`.
- **Controlled Partial Claims:** Lets recipients claim accrued funds incrementally while preserving an explicit continuing output and updated `InlineDatum` on-chain.
- **Predictable Cancellation:** When `cancelable` is enabled, settles accrued recipient entitlements and refunds remaining locked funds to `sender` according to explicit on-chain rules.

## 2. Business Model & Adoption Path

- **Target Initial Segments:** Distributed engineering/research teams, grant/milestone programs, and service retainers that benefit from transparent vesting schedules and clean offboarding/cancellation semantics.
- **Monetization & Value Capture:** Low-friction protocol/platform fee on stream creation or settlement, plus B2B tooling (multi-stream templates, compliance/audit exports, and indexer/treasury views) once core on-chain reliability is proven.
- **Why eUTxO + Plutus V3:** Isolated UTxOs avoid shared global mutable state bottlenecks, enforce strict script/datum/validity checks at spend time, and keep off-chain UI/SDK calculations cleanly separated from consensus enforcement.

## 3. Execution Governance, Safety Boundaries & Known Scope

- **Deterministic Off-Chain / On-Chain Split:** Off-chain tooling computes estimates and builds transactions; Plutus V3 enforces authorization, time bounds, claim limits, and continuing datum integrity.
- **Human Sign-Off & Operational Hygiene:** Every state-changing action requires explicit cryptographic signing and pre-submission review; keys, mnemonics, and `.env` files stay out of version control.
- **Transparent Preprod Evidence:** Script hash `ed8f7eda27e1955958b813f7132575dcb9d4de79039a4839252616cf`, script address `addr_test1wrkc7lk6ylse2k2chqflwye9whwtn4x70ype5jpey5npdnc3r6sda`, and creation tx `4a208f2ffe45f41454a07994713e36b53428659f7fd0981caff10448f2c9aaed` (`#0`, `5000000` lovelace, where that fixture UTxO currently has `claimable = 0` and `cancelable = false`).

## 4. Live Pitch (10 Min) & Q&A (10 Min) Checklist

- **Minutes 0-2:** Problem & who hurts today.
- **Minutes 2-5:** StreamVault workflow (create, cliff/linear claim, cancel) & value proposition.
- **Minutes 5-8:** Why Cardano eUTxO / Plutus V3 + security invariants & Preprod verification.
- **Minutes 8-10:** Business model, adoption wedge, and roadmap.
- **Q&A Readiness:** Be ready to explain validity range lower/upper bounds, continuing datum immutability, double-satisfaction/UTxO contention considerations, and the exact Preprod UTxO state.
