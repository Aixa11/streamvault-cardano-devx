# StreamVault — Preprod Identifiers & Technical/Business Q&A Playbook

## 1. Verified Preprod & Repository Identifiers

- **Repository:** `https://github.com/Aixa11/streamvault-cardano-devx` (branch `main`, audited commit `d0c4b8650bb4bc60fd06aca76369a62b125afd56`)
- **Network:** Cardano Preprod (`networkId = 0`)
- **Script Hash:** `ed8f7eda27e1955958b813f7132575dcb9d4de79039a4839252616cf`
- **Script Address:** `addr_test1wrkc7lk6ylse2k2chqflwye9whwtn4x70ype5jpey5npdnc3r6sda`
- **Stream Creation TxHash:** `4a208f2ffe45f41454a07994713e36b53428659f7fd0981caff10448f2c9aaed` (`5000000` lovelace locked on output `#0`)
- **Observed Fixture UTxO State:** `claimable = 0` and `cancelable = false` on `4a208f2ffe45f41454a07994713e36b53428659f7fd0981caff10448f2c9aaed#0`

## 2. Sharp Q&A Answers (10-Minute Q&A Session)

- **Why eUTxO instead of an account model?** Each stream is isolated in its own UTxO with explicit datum and redeemer validation, preventing shared global state contention and making every state transition explicit and auditable.
- **How are time, cliff, and linear vesting handled?** The validator checks transaction validity bounds (`validity_range`) rather than trusting off-chain timestamps, returns `0` before `cliff_time`, scales linearly between `start_time` and `end_time`, and caps total vested amount at `total_amount`.
- **How are partial claims protected against datum tampering?** A partial claim requires `recipient` authorization, enforces `claimed_amount + amount <= max_vested` and `<= total_amount`, and requires a continuing output back to the script address with an `InlineDatum` that updates `claimed_amount` while keeping immutable stream fields intact.
- **How does cancellation work, and what about `cancelable = false`?** Cancellation requires `sender` authorization and `cancelable == True` in the datum; if `cancelable` is `False`, the validator rejects cancellation. On `4a208f2ffe45f41454a07994713e36b53428659f7fd0981caff10448f2c9aaed#0`, we transparently verified both `claimable = 0` and `cancelable = false`.
- **How do you prevent double satisfaction or multi-UTxO ambiguity?** Each stream UTxO carries its own datum and script rules, and spending/settlement logic verifies recipient/sender payouts and continuing output state cleanly rather than relying on implicit assumptions.
- **What is the commercial model and why a PDF + Preprod evidence?** We target high-trust recurring payouts, grants, and milestone retainers via low-friction creation/settlement fees plus B2B reporting/treasury features, while pairing an executive PDF deck with reproducible Preprod verification.
