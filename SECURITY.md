# StreamVault Security Model & Preprod Adversarial Verification

## 1. Threat Model & eUTxO Invariants (on-chain/validators/stream_vault.ak)

StreamVault enforces time-bounded linear streaming and vesting on Cardano eUTxO using **Aiken / Plutus V3**.

- **Temporal Bounds & Linear Vesting (`vested_amount_at`, `extract_lower_bound_ms`, `validity_upper_ok`):** Requires a finite validity lower bound and rejects contradictory upper bounds. Before `cliff_time`, vested funds equal `0`; at or after `end_time`, vested funds equal `total_amount`; in between, vesting scales linearly by `(total_amount * elapsed) / duration`.
- **Recipient Authorization, Claim Monotonicity & Continuing Datum (`Claim`):** Requires `recipient` signature (`signed_by`), `amount > 0`, `claimed_amount + amount <= max_vested`, and `claimed_amount + amount <= total_amount`. For partial claims, enforces a single continuing output back to `own_address` with an `InlineDatum(StreamDatum)` that updates `claimed_amount` while keeping all other datum fields unchanged.
- **Sender Authorization, Cancelability & Settlement (`Cancel`):** Requires `sender` signature (`signed_by`) and `cancelable == True`. Settles pending vested lovelace to `recipient` and refunds remaining locked lovelace to `sender` across outputs (`lovelace_paid_to_pkh`).

## 2. Adversarial Preprod Suite (`off-chain/src/attacks-preprod.ts`)

```bash
NODE_PATH=./off-chain/node_modules ./off-chain/node_modules/.bin/tsx off-chain/src/attacks-preprod.ts
NODE_PATH=./off-chain/node_modules ./off-chain/node_modules/.bin/tsx off-chain/src/attacks-preprod.ts --send
```

| Attack Scenario | Guarded Invariant | Expected Result |
| :--- | :--- | :--- |
| Claim above vested / total balance | `within_vested && within_total` (`Claim`) | Rejected (`PlutusFailure` / evaluation error) |
| Tampered continuing datum on partial claim | `datum_ok` (`Claim` continuing output) | Rejected (`PlutusFailure` / datum mismatch) |
| Unauthorized cancellation (missing `sender` sig) | `valid_sig` (`Cancel`) | Rejected (missing witness / `PlutusFailure`) |
| Canceling non-cancelable stream (`cancelable: false`) | `is_cancelable` (`Cancel`) | Rejected (`PlutusFailure`) |

## 3. Operational Hygiene & Scope Notes

- Secrets, `.env*` files, private keys, and seed mnemonics are excluded from version control.
- Script hashes and script addresses are derived dynamically from the compiled Plutus V3 bytecode.
- Live Preprod submission (`--send`) requires funded testnet UTxOs and valid transaction validity bounds for the current slot.
