# StreamVault — Guion de Pitch y Modelo de Rentabilidad

## 1. Problema
Los pagos recurrentes, nóminas/estipendios, grants y calendarios de vesting suelen depender de lotes manuales o custodias centralizadas, generando retrasos operativos, falta de trazabilidad en tiempo real y riesgo de contraparte.

## 2. Solución (StreamVault)
Protocolo de streaming y vesting lineal en Cardano escrito en Aiken, con SDK off-chain en TypeScript/MeshJS y CLI verificable en Preprod y devnet. Soporta cliff, retiros parciales (Claim) y cancelación con reparto proporcional (Cancel) cuando el stream es cancelable.

## 3. Ventaja de Cardano (eUTxO)
Cada stream vive en su propio UTxO con inline datum explícito (`sender`, `recipient`, `totalAmount`, `claimedAmount`, `startTimeMs`, `endTimeMs`, `cliffTimeMs`, `cancelable`), permitiendo auditoría directa y reglas de gasto deterministas.

## 4. Modelo de Rentabilidad
1. Origination / Protocol Fee: comisión baja por creación de stream (0.25% a 0.50% sobre el total o tarifa mínima fija) en flujos comerciales, nóminas y grants recurrentes.
2. Developer & Treasury Tier: plan recurrente para DAOs, startups y empresas que requieran indexación dedicada, webhooks, reportes contables y soporte técnico.
3. White-Label / Custom Modules: desarrollos a medida (múltiples destinatarios, cliffs escalonados o integración con tesorerías con opt-in explícito).
