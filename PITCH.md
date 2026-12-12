# StreamVault — Pitch Script and Business Model

## 1. Problem
Recurring payouts, payroll or stipends, grants, and token vesting schedules often rely on manual batch processing or centralized custodians, creating operational delays, limited real-time visibility, and counterparty risk.

## 2. Solution (StreamVault)
StreamVault is a linear streaming and vesting protocol on **Cardano** built with **Plutus V3 / Aiken**, paired with a **TypeScript / MeshJS** off-chain SDK and a verifiable CLI for **Cardano Preprod** and devnet. It supports cliff periods, partial claims (`Claim`), and proportional settlement upon cancellation (`Cancel`) when a stream is marked as cancelable.

## 3. Why Cardano (eUTxO)
Each stream is isolated in its own script UTxO with an explicit inline datum (`sender`, `recipient`, `totalAmount`, `claimedAmount`, `startTimeMs`, `endTimeMs`, `cliffTimeMs`, `cancelable`). This structure enables transparent on-chain inspection and deterministic spending validation.

## 4. Business & Monetization Model
1. **Origination / Protocol Fee:** A low fee on stream creation (for example, 0.25% to 0.50% of the streamed amount or a small fixed fee) for commercial disbursements, contributor payroll, and recurring grants.
2. **Developer & Treasury Tier:** A recurring subscription for DAOs, startups, and organizations needing dedicated indexing, webhooks, accounting exports, and technical support.
3. **White-Label / Custom Modules:** Custom extensions (such as multi-recipient streams, stepped cliffs, or treasury integrations) delivered on an explicit opt-in basis.

## 5. Current Status & Business Phase Roadmap
- **Preprod Verification:** Compiled with Aiken and MeshJS, unit-tested, and demonstrated on Cardano Preprod (`networkId = 0`) at script address `addr_test1wrw8kyfjyhusjpw4pme4pavgtr2a4mun90drel6ep3cgmqqqy53xx` (stream creation tx `f668662a4040f4681aa172dfa646eb5aa276fdd99d06f2365789db0bfc43ee71`).
- **Next Steps:** Complete live claim/cancel execution alignment on Preprod and refine the business presentation for the Business Phase (December 14–15, 2026).
