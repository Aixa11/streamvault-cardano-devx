# StreamVault (Cardano DevX)

Linear streaming and vesting protocol on **Cardano** (**Plutus V3 / Aiken**) with a TypeScript / **MeshJS** off-chain SDK and a **Cardano Preprod** (`networkId = 0`) demonstration CLI.

## Project Overview

StreamVault enables deterministic, time-based token streaming and linear vesting on Cardano's extended UTxO (**eUTxO**) model. Each stream is stored in its own script UTxO with an explicit inline datum (`sender`, `recipient`, `totalAmount`, `claimedAmount`, `startTimeMs`, `endTimeMs`, `cliffTimeMs`, `cancelable`), supporting:

- **Cliff periods** before vesting unlocks begin.
- **Partial claims (`Claim`)** of vested funds up to the currently unlocked balance.
- **Cancellation (`Cancel`)** with proportional settlement between recipient and sender when `cancelable` is enabled.

Built on a repository initialized with `cardano-init` and `ContractsLibrary` (`giftcard`, devnet tooling, and off-chain test harness), with `stream_vault` and the Preprod stream demo CLI added as the core hackathon contribution.

## Team

- **Aixa Benítez** — Solo Builder (On-chain Aiken validators, off-chain MeshJS SDK, Preprod deployment & verification, pitch & documentation)

## Pitch & Business Documentation

- Pitch deck PDF: [PITCH.pdf](./PITCH.pdf)
- Pitch notes & monetization model: [PITCH.md](./PITCH.md)

## Cardano Preprod Deployment & Identifiers

- **Network:** Preprod (`networkId = 0`)
- **Script Address (`scriptAddress`):** `addr_test1wrw8kyfjyhusjpw4pme4pavgtr2a4mun90drel6ep3cgmqqqy53xx`
- **Policy IDs & Script Hashes (`blueprint/plutus.json`):**
  - `giftcard.gift_card.mint` policy ID: `876dbae38b2798316a0e0286c927477721d3cf0d8d035069a1964779`
  - `stream_vault.stream_vault.spend` script hash: `f31331ee3cde661665cf576d8dce5f6ba2ab6a34adedfc693d557c32`
  - `giftcard.redeem.spend` script hash: `8852c93eced77bf2f47bf8dcfae478e32556b98df0533235f8cf7655`
- **Demo Wallet (`sender` / `recipient`):** `addr_test1qrswns27spahnuw93824a6rd4ele9hs0gjctwswn7hhtegjjkdez2e7466u4ljfunsz96xe6cqw8tcfw223ax9p8sxkqx5pd8m` (`pkh: e0e9c15e807b79f1c589d55ee86dae7f92de0f44b0b741d3f5eebca2`)
- **Stream Creation Tx (5 tADA / `5000000` lovelace):** `f668662a4040f4681aa172dfa646eb5aa276fdd99d06f2365789db0bfc43ee71` (`fee: 171881` lovelace)
- **Prior Reference Creation Tx:** `9569b5f363aa715c9ffe2a565b6957499c09cc7a25b3ac8f89ed1c2af6c08eaa`

## Eligibility & Repository Verification Checklist

- **Root Commit Timestamp:** Verified in Git history (`d05cfd25317f4f31bdf80ae40b5e5197cf46d250` at `2026-12-10T11:54:20-03:00` / `14:54:20 UTC`, after the Dec 10, 12:00 UTC threshold) initialized with `cardano-init` and `ContractsLibrary`.
- **GitHub Repository Creation & Participant Rules:** Confirm directly on GitHub that the repository creation timestamp is after Dec 10, 2026, 12:00 UTC, and confirm all personal eligibility terms from the official hackathon rules (age requirement, non-excluded jurisdiction/citizenship, no employment or immediate family tie with IOG or alwaystrue, and no prior Cardano hackathon prize win).

## Build and Tests

Run from the repository root:

- `just build`
- `just test`
- `(cd off-chain && npm test)`

## CLI Commands (`preprod-demo.ts`)

Set the CLI command variable and run subcommands:

- `DEMO_CLI="NODE_PATH=./off-chain/node_modules ./off-chain/node_modules/.bin/tsx off-chain/src/preprod-demo.ts"`
- `eval "$DEMO_CLI info"`
- `eval "$DEMO_CLI create-demo"`
- `eval "$DEMO_CLI create-demo --send"`
- `eval "$DEMO_CLI claim --tx-hash f668662a4040f4681aa172dfa646eb5aa276fdd99d06f2365789db0bfc43ee71"`
- `eval "$DEMO_CLI claim --tx-hash f668662a4040f4681aa172dfa646eb5aa276fdd99d06f2365789db0bfc43ee71 --send"`
- `eval "$DEMO_CLI cancel --tx-hash f668662a4040f4681aa172dfa646eb5aa276fdd99d06f2365789db0bfc43ee71"`
- `eval "$DEMO_CLI cancel --tx-hash f668662a4040f4681aa172dfa646eb5aa276fdd99d06f2365789db0bfc43ee71 --send"`

## Preprod Verification & Identifiers

- **Network:** Cardano Preprod (`networkId = 0`)
- **Script Hash:** `ed8f7eda27e1955958b813f7132575dcb9d4de79039a4839252616cf`
- **Script Address:** `addr_test1wrkc7lk6ylse2k2chqflwye9whwtn4x70ype5jpey5npdnc3r6sda`
- **Stream Creation TxHash (Preprod):** `4a208f2ffe45f41454a07994713e36b53428659f7fd0981caff10448f2c9aaed` (`5000000` lovelace locked on output `#0`)
- **Adversarial & Lifecycle Checks:** Verified with `off-chain/src/attacks-preprod.ts` and `off-chain/src/preprod-demo.ts` against `4a208f2ffe45f41454a07994713e36b53428659f7fd0981caff10448f2c9aaed#0` (rejecting invalid spend attempts and confirming `claimable = 0` / `cancelable = false` state on that fixture UTxO).
