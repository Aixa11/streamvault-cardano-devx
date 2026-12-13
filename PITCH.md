# StreamVault — Tesis de Negocio, Mecánica y Arquitectura en Cardano (Plutus V3)

**Autora:** Aixa Benítez (Solo Builder)  
**Red de referencia:** Cardano Preprod (`networkId = 0`)  
**Repositorio:** `https://github.com/Aixa11/streamvault-cardano-devx`

---

## 1. Tesis Central

StreamVault convierte acuerdos de pago escalonados en el tiempo en estados explícitos e inspeccionables sobre el modelo **eUTxO** de Cardano, mediante **Aiken / Plutus V3** *on-chain* y **TypeScript / MeshJS** *off-chain*.

Es un prototipo de *streaming* lineal y *vesting* en **Cardano Preprod**, no un producto auditado en *mainnet* ni un sistema de verificación automática de entregables o nómina en producción.

---

## 2. El Problema Operativo

Los equipos que gestionan pagos recurrentes o escalonados en ADA enfrentan fricciones concretas:

* **Riesgo de adelanto para el emisor:** pagar un monto global por adelantado compromete capital antes de que transcurra el plazo acordado.
* **Espera operativa para el destinatario:** las transferencias manuales exigen coordinación repetida incluso cuando el cronograma está definido.
* **Conciliación fragmentada:** una planilla y un historial de transacciones no reflejan por sí solos el saldo devengado pendiente ni el remanente del acuerdo.

---

## 3. Solución y Reglas del Stream

Cada *stream* representa un acuerdo temporal codificado en un `StreamDatum` explícito sobre su propio UTxO:

1. **Cliff:** define el umbral temporal previo al cual no hay fondos disponibles para reclamar; al superarlo, el devengo sigue la curva lineal entre `start_time` y `end_time`.
2. **Claim parcial:** el destinatario firma y retira hasta el límite de lo devengado no cobrado (`vested - claimed`), manteniendo un *continuing output* con el `InlineDatum` actualizado y los campos inmutables preservados.
3. **Cancel condicional:** únicamente si `cancelable = true` y firma el `sender`, liquida lo devengado pendiente al destinatario y devuelve el saldo no devengado al emisor.

---

## 4. Ejemplo Ilustrativo de Mecánica (5 tADA · Cliff 20%)

* **Create:** se bloquean `5.00 tADA` con `claimed = 0`.
* **Al 35% del período:** `vested = 1.75 tADA` → *claim* de `1.75 tADA` (quedan `3.25 tADA` en el *stream*).
* **Al 60% del período:** `vested = 3.00 tADA` → `claimable = 1.25 tADA` (`3.00 - 1.75`).
* **Cancel (si está habilitado):** liquida `1.25 tADA` al *recipient* y `2.00 tADA` al *sender* (`1.25 + 2.00 = 3.25 tADA`).

*(Cálculo ilustrativo bruto, sin comisiones de red ni de protocolo; independiente del fixture documentado en Preprod).*

---

## 5. Por Qué Cardano eUTxO

* **Un stream = un UTxO:** evita la contención de un estado global mutable compartido entre *streams* independientes.
* **Ventanas de validez explícitas:** el validador evalúa `validity_range` en lugar de depender de relojes *off-chain*.
* **Continuidad verificada:** cada *claim* parcial exige coherencia entre el UTxO consumido, el *continuing output* y el `InlineDatum`.

---

## 6. Evidencia en Preprod y Controles de Seguridad

* **Script Hash:** `ed8f7eda27e1955958b813f7132575dcb9d4de79039a4839252616cf`
* **Script Address (`networkId = 0`):** `addr_test1wrkc7lk6ylse2k2chqflwye9whwtn4x70ype5jpey5npdnc3r6sda`
* **Create TxHash (`output #0` · `5,000,000` lovelace):** `4a208f2ffe45f41454a07994713e36b53428659f7fd0981caff10448f2c9aaed`
* **Estado documentado del fixture:** `claimable = 0` y `cancelable = false`.

Antes de operar con fondos reales, se mantienen como *gates* explícitos: reforzar la verificación explícita del pago al *recipient* en *Claim*, probar asignaciones con múltiples entradas en *Cancel*, conciliar identificadores entre *blueprint*, *spec* y despliegue, y realizar revisión independiente.

---

## 7. Segmento Inicial, Economía Hipotética y Hoja de Ruta

* **Segmento inicial propuesto:** equipos pequeños nativos de Cardano que gestionan pagos recurrentes a contribuidores, *grants* o *retainers* con cronograma claro.
* **Hipótesis comercial (ilustrativa):** comisión de originación propuesta de `0.50%` sobre volumen financiado (ejemplo de `20` equipos × `$10,000/mes` = `$200,000` de volumen bruto y `$1,000/mes` brutos frente a `$700/mes` de costos operativos asumidos, con punto de equilibrio ilustrativo en `$140,000/mes`; no representa ingresos actuales ni comisión ya cobrada en cadena).
* **Validación y roadmap:** entrevistas a operadores, pilotos controlados con *design partners*, cierre de *gates* de seguridad e integración *frontend* con proveedor antes de evaluar *mainnet*.
