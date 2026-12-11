# StreamVault — Especificación Técnica

## 1. Propósito y modelo EUTXO
**StreamVault** es un protocolo de pagos programables por *streaming* y *escrow* sobre Cardano (Plutus V3 / EUTXO). Cada *stream* vive en su propio UTxO en la dirección del validador `stream_vault`, evitando contención de estado global y permitiendo retiros parciales progresivos (`Claim`) o liquidación anticipada (`Cancel`) según reglas determinísticas.

## 2. Tipos On-Chain (`on-chain/validators/stream_vault.ak`)

### `StreamDatum`
| Campo | Tipo Aiken | Descripción |
| :--- | :--- | :--- |
| `sender` | `VerificationKeyHash` (`ByteArray`) | Hash de clave de verificación de quien fondea el *stream*. |
| `recipient` | `VerificationKeyHash` (`ByteArray`) | Hash de clave de verificación de quien cobra el flujo. |
| `total_amount` | `Int` | Monto total asignado al *stream* en lovelaces. |
| `claimed_amount` | `Int` | Monto acumulado ya cobrado en lovelaces. |
| `start_time` | `Int` | Timestamp POSIX (ms) de inicio de devengamiento. |
| `end_time` | `Int` | Timestamp POSIX (ms) de fin de devengamiento. |
| `cliff_time` | `Int` | Timestamp POSIX (ms) mínimo antes del cual no se puede cobrar. |
| `cancelable` | `Bool` | Si es `True`, el `sender` puede cancelar el *stream*. |

### `StreamRedeemer`
* `Claim { amount: Int }`: Reclama `amount` lovelaces hasta el máximo devengado a `validity_range.lower_bound`.
* `Cancel`: Cancela el *stream* si `cancelable == True` y está firmado por `sender`.

## 3. Reglas de devengamiento y validación
Dado un instante `now_ms` extraído del límite inferior finito de `tx.validity_range`:
* Si `now_ms < cliff_time`: el monto devengado (`vested`) es `0`.
* Si `now_ms >= end_time` o `end_time <= start_time`: el monto devengado es `total_amount`.
* En tramo lineal (`start_time <= now_ms < end_time`):
  `vested = (total_amount * (max(now_ms, start_time) - start_time)) / (end_time - start_time)`.

### Transición `Claim { amount }`
1. Requiere `amount > 0` y firma de `recipient` en `extra_signatories`.
2. Exige `claimed_amount + amount <= vested` y `claimed_amount + amount <= total_amount`.
3. Si `claimed_amount + amount < total_amount`, exige exactamente un output continuo hacia `own_address` con `InlineDatum(StreamDatum { ..datum, claimed_amount: claimed_amount + amount })` y valor en lovelaces `>= locked_lovelace - amount`.

### Transición `Cancel`
1. Requiere `cancelable == True` y firma de `sender` en `extra_signatories`.
2. Calcula `max_claimable_now = max(0, vested_now - claimed_amount)` y `refund_to_sender = locked_lovelace - max_claimable_now`.
3. Verifica pago a `recipient` (`>= max_claimable_now` si `max_claimable_now > 0`) y reembolso a `sender` (`>= refund_to_sender` si `refund_to_sender > 0`).

## 4. Módulo Off-Chain (`off-chain/src/streamVault.ts`)
Expone los tipos `StreamDatum` y `StreamRedeemer` (`bigint` para montos y *timestamps* en ms), junto con:
* `getStreamVaultValidator()`, `getStreamVaultScriptHash()`, `getStreamVaultAddress(networkId)` a partir de `bundledBlueprint`.
* `serializeStreamDatum()`, `deserializeStreamDatum()`, `serializeStreamRedeemer()`.
* `calculateVestedAmount()`, `calculateClaimableAmount()`, `calculateCancellationSplit()`, `sumLovelace()`.
