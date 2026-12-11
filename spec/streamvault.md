# StreamVault — Especificación Técnica del Protocolo (Cardano EUTXO)

## 1. Modelo EUTXO y Red de Prueba
- **Red activa de pruebas:** Cardano `preprod` (Network ID `0`)
- **Script Hash:** `dc7b113225f90905d50ef350f58858d5daef932bda3cff590c708d80`
- **Script Address (`preprod`):** `addr_test1wrw8kyfjyhusjpw4pme4pavgtr2a4mun90drel6ep3cgmqqqy53xx`
- **Aislamiento de estado:** cada *stream* vive en su propio UTxO en la dirección del script, evitando contención global de estado y preservando el *datum* y los fondos restantes en salidas continuas.

## 2. Estructura del Datum (`StreamDatum`)
- `sender`: *Payment Key Hash* (28 bytes hex) del remitente que fondea el *stream*.
- `recipient`: *Payment Key Hash* (28 bytes hex) del destinatario que reclama fondos devengados.
- `totalAmount`: monto total del *stream* en `lovelace` (`bigint`).
- `claimedAmount`: monto ya reclamado por el destinatario en `lovelace` (`bigint`).
- `startTimeMs`: marca de tiempo de inicio del devengo en milisegundos POSIX (`bigint`).
- `endTimeMs`: marca de tiempo de finalización del devengo en milisegundos POSIX (`bigint`).
- `cliffTimeMs`: marca de tiempo de *cliff* en milisegundos POSIX (`bigint`).
- `cancelable`: booleano que indica si el *stream* admite cancelación.

## 3. Reglas de Cálculo Off-Chain / Devengo
- **Monto devengado (`calculateVestedAmount`):**
  - Si `nowMs < cliffTimeMs` o `nowMs <= startTimeMs`: `0`.
  - Si `nowMs >= endTimeMs`: `totalAmount`.
  - En tramo lineal (`startTimeMs < nowMs < endTimeMs` y `nowMs >= cliffTimeMs`): prorrateo entero sobre `totalAmount` según el avance transcurrido entre `startTimeMs` y `endTimeMs`.
- **Monto reclamable (`calculateClaimableAmount`):**
  - `claimable = vested > claimedAmount ? vested - claimedAmount : 0n`.
  - `remainingAfterFullClaim = totalAmount - (claimedAmount + claimable)`.
- **Reparto por cancelación (`calculateCancellationSplit`):**
  - Distribuye el saldo no reclamado del *stream* entre el pago correspondiente al destinatario (`recipientPayout`) y el reembolso al remitente (`senderRefund`) según las reglas de devengo al momento de la cancelación.

## 4. Transacciones y Verificación
- **Creación (`buildCreateStreamTx`):** bloquea fondos en la dirección del script con su `StreamDatum` asociado.
- **Reclamo (`buildClaimStreamTx`):** retira los fondos devengados disponibles para el `recipient`.
- **Cancelación (`buildCancelStreamTx`):** liquida/cancela el *stream* según la configuración `cancelable` y los montos devengados/reclamados.
