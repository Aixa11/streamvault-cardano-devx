import {
  deserializeDatum,
  mConStr0,
  mConStr1,
  resolvePlutusScriptAddress,
  resolveScriptHash,
  UTxO,
} from "@meshsdk/core";
import { bundledBlueprint } from "./blueprint.generated.js";

export const STREAM_VAULT_LANGUAGE_VERSION = "V3" as const;

export type StreamDatum = {
  sender: string;
  recipient: string;
  totalAmount: bigint;
  claimedAmount: bigint;
  startTimeMs: bigint;
  endTimeMs: bigint;
  cliffTimeMs: bigint;
  cancelable: boolean;
};

export type StreamRedeemer =
  | { kind: "Claim"; amount: bigint }
  | { kind: "Cancel" };

type BlueprintValidator = {
  title: string;
  compiledCode: string;
  hash?: string;
};

/**
 * Busca el validador `stream_vault.stream_vault.spend` dentro del blueprint empaquetado.
 */
export function getStreamVaultValidator(): BlueprintValidator {
  const validators = (bundledBlueprint as { validators?: BlueprintValidator[] })
    .validators;
  if (!Array.isArray(validators)) {
    throw new Error("Blueprint does not contain a validators array");
  }

  const found = validators.find(
    (v) =>
      v.title.startsWith("stream_vault.stream_vault.") ||
      v.title.includes("stream_vault"),
  );

  if (!found || !found.compiledCode) {
    throw new Error(
      "Could not locate compiledCode for stream_vault in bundledBlueprint",
    );
  }

  return found;
}

export function getStreamVaultScriptHash(): string {
  const validator = getStreamVaultValidator();
  return resolveScriptHash(validator.compiledCode, STREAM_VAULT_LANGUAGE_VERSION);
}

export function getStreamVaultAddress(networkId: 0 | 1 = 0): string {
  const validator = getStreamVaultValidator();
  return resolvePlutusScriptAddress(
    { code: validator.compiledCode, version: STREAM_VAULT_LANGUAGE_VERSION },
    networkId,
  );
}

function toPlutusBool(value: boolean) {
  return value ? mConStr1([]) : mConStr0([]);
}

function fromPlutusBool(data: unknown): boolean {
  if (typeof data === "object" && data !== null && "constructor" in data) {
    return (data as { constructor: number }).constructor === 1;
  }
  return Boolean(data);
}

/**
 * Serializa `StreamDatum` al formato Plutus Data esperado por el validador Aiken.
 */
export function serializeStreamDatum(datum: StreamDatum) {
  return mConStr0([
    datum.sender,
    datum.recipient,
    datum.totalAmount,
    datum.claimedAmount,
    datum.startTimeMs,
    datum.endTimeMs,
    datum.cliffTimeMs,
    toPlutusBool(datum.cancelable),
  ]);
}

/**
 * Deserializa un inline datum CBOR/JSON de una UTxO en `StreamDatum`.
 */
export function deserializeStreamDatum(plutusDataHex: string): StreamDatum {
  const raw = deserializeDatum(plutusDataHex) as {
    fields?: unknown[];
  };
  const fields = raw.fields ?? [];
  if (fields.length < 8) {
    throw new Error(
      `Invalid StreamDatum fields count: expected 8, got ${fields.length}`,
    );
  }

  return {
    sender: String(fields[0]),
    recipient: String(fields[1]),
    totalAmount: BigInt(fields[2] as string | number | bigint),
    claimedAmount: BigInt(fields[3] as string | number | bigint),
    startTimeMs: BigInt(fields[4] as string | number | bigint),
    endTimeMs: BigInt(fields[5] as string | number | bigint),
    cliffTimeMs: BigInt(fields[6] as string | number | bigint),
    cancelable: fromPlutusBool(fields[7]),
  };
}

/**
 * Serializa `StreamRedeemer` (`Claim { amount }` o `Cancel`).
 */
export function serializeStreamRedeemer(redeemer: StreamRedeemer) {
  if (redeemer.kind === "Claim") {
    return mConStr0([redeemer.amount]);
  }
  return mConStr1([]);
}

/**
 * Calcula el monto acumulado devengado (vested) a un instante `nowMs` (POSIX en ms).
 * Replica exactamente la lógica determinística del validador `stream_vault.ak`.
 */
export function calculateVestedAmount(
  datum: Pick<
    StreamDatum,
    "totalAmount" | "startTimeMs" | "endTimeMs" | "cliffTimeMs"
  >,
  nowMs: bigint,
): bigint {
  if (nowMs < datum.cliffTimeMs) {
    return 0n;
  }
  if (nowMs >= datum.endTimeMs || datum.endTimeMs <= datum.startTimeMs) {
    return datum.totalAmount;
  }
  const effectiveNow = nowMs < datum.startTimeMs ? datum.startTimeMs : nowMs;
  const elapsed = effectiveNow - datum.startTimeMs;
  const duration = datum.endTimeMs - datum.startTimeMs;
  return (datum.totalAmount * elapsed) / duration;
}

/**
 * Calcula cuánto puede reclamar hoy el `recipient` y cuánto remanente queda en el stream.
 */
export function calculateClaimableAmount(
  datum: StreamDatum,
  nowMs: bigint,
): {
  vested: bigint;
  claimable: bigint;
  remainingAfterFullClaim: bigint;
} {
  const vested = calculateVestedAmount(datum, nowMs);
  const claimable = vested > datum.claimedAmount ? vested - datum.claimedAmount : 0n;
  const remainingAfterFullClaim =
    datum.totalAmount - (datum.claimedAmount + claimable);

  return {
    vested,
    claimable,
    remainingAfterFullClaim,
  };
}

/**
 * Calcula el reparto al cancelar el stream en `nowMs`:
 * pago pendiente al `recipient` y reembolso al `sender`.
 */
export function calculateCancellationSplit(
  datum: StreamDatum,
  lockedLovelace: bigint,
  nowMs: bigint,
): {
  recipientPayout: bigint;
  senderRefund: bigint;
} {
  const vested = calculateVestedAmount(datum, nowMs);
  const recipientPayout =
    vested > datum.claimedAmount ? vested - datum.claimedAmount : 0n;
  const senderRefund =
    lockedLovelace > recipientPayout ? lockedLovelace - recipientPayout : 0n;

  return {
    recipientPayout,
    senderRefund,
  };
}

/**
 * Suma los lovelaces de una lista de UTxOs.
 */
export function sumLovelace(utxos: UTxO[]): bigint {
  return utxos.reduce((acc, u) => {
    const lovelaceAsset = u.output.amount.find((a) => a.unit === "lovelace");
    return acc + BigInt(lovelaceAsset ? lovelaceAsset.quantity : "0");
  }, 0n);
}
