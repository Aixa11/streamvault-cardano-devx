import {
  BuiltTx,
  deserializeDatum,
  IFetcher,
  ISubmitter,
  mConStr0,
  mConStr1,
  NetworkInput,
  output,
  resolvePlutusScriptAddress,
  resolveScriptHash,
  spend,
  TxBuilder,
  TxWallet,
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

export type StreamVaultClientConfig = {
  fetcher?: IFetcher;
  provider?: unknown;
  submitter?: ISubmitter;
  txBuilder?: TxBuilder;
  networkId?: 0 | 1;
};

export type CreateStreamParams = {
  payer: TxWallet;
  senderPkh: string;
  recipientPkh: string;
  totalAmountLovelace: bigint;
  startTimeMs: bigint;
  endTimeMs: bigint;
  cliffTimeMs: bigint;
  cancelable: boolean;
};

export type ClaimStreamParams = {
  recipientWallet: TxWallet;
  recipientAddress: string;
  recipientPkh: string;
  streamUtxo: UTxO;
  datum: StreamDatum;
  amountLovelace: bigint;
  nowMs: bigint;
  requiredSigners?: string[];
  invalidBeforeSlot?: number;
};

export type CancelStreamParams = {
  senderWallet: TxWallet;
  senderAddress: string;
  senderPkh: string;
  recipientAddress: string;
  streamUtxo: UTxO;
  datum: StreamDatum;
  nowMs: bigint;
  requiredSigners?: string[];
  invalidBeforeSlot?: number;
};

export function getStreamVaultValidator(): BlueprintValidator {
  const validators = (bundledBlueprint as { validators?: BlueprintValidator[] })
    .validators;
  if (!Array.isArray(validators)) {
    throw new Error("Blueprint does not contain a validators array");
  }

  const found = validators.find(
    (v) =>
      v.title === "stream_vault.stream_vault.spend" ||
      v.title.startsWith("stream_vault.stream_vault."),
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
  return resolveScriptHash(
    validator.compiledCode,
    STREAM_VAULT_LANGUAGE_VERSION,
  );
}

export function getStreamVaultHashReport(networkId: 0 | 1 = 0) {
  const validator = getStreamVaultValidator();
  const computedHash = getStreamVaultScriptHash();
  return {
    title: validator.title,
    blueprintHash: validator.hash ?? computedHash,
    computedHash,
    aligned: (validator.hash ?? computedHash) === computedHash,
    scriptAddress: resolvePlutusScriptAddress(
      { code: validator.compiledCode, version: STREAM_VAULT_LANGUAGE_VERSION },
      networkId,
    ),
  };
}

export function getStreamVaultAddress(networkId: 0 | 1 = 0): string {
  const validator = getStreamVaultValidator();
  getStreamVaultScriptHash();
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

function formatUnknownForLog(val: unknown): string {
  try {
    return JSON.stringify(val, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
  } catch {
    return String(val);
  }
}

function unwrapPlutusField(val: unknown): unknown {
  if (val === null || val === undefined) return "";
  if (
    typeof val === "string" ||
    typeof val === "number" ||
    typeof val === "bigint" ||
    typeof val === "boolean"
  ) {
    return val;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return "";
    return unwrapPlutusField(val[0]);
  }
  if (typeof val === "object") {
    const rec = val as Record<string, unknown>;
    if ("int" in rec && rec.int !== undefined) {
      return unwrapPlutusField(rec.int);
    }
    if ("integer" in rec && rec.integer !== undefined) {
      return unwrapPlutusField(rec.integer);
    }
    if ("bytes" in rec && rec.bytes !== undefined) {
      return unwrapPlutusField(rec.bytes);
    }
    if ("value" in rec && rec.value !== undefined) {
      return unwrapPlutusField(rec.value);
    }
    if (Array.isArray(rec.list) && rec.list.length > 0) {
      return unwrapPlutusField(rec.list[0]);
    }
    if (Array.isArray(rec.fields) && rec.fields.length > 0) {
      return unwrapPlutusField(rec.fields[0]);
    }
    if ("constructor" in rec) {
      return val;
    }
  }
  throw new Error(`No se pudo extraer campo Plutus: ${formatUnknownForLog(val)}`);
}

function toBigIntField(val: unknown): bigint {
  let unwrapped = unwrapPlutusField(val);
  if (typeof unwrapped === "object" && unwrapped !== null) {
    const rec = unwrapped as Record<string, unknown>;
    if ("int" in rec && rec.int !== undefined) {
      unwrapped = unwrapPlutusField(rec.int);
    }
  }
  if (typeof unwrapped === "bigint") return unwrapped;
  if (typeof unwrapped === "number") return BigInt(Math.trunc(unwrapped));
  if (typeof unwrapped === "string") return BigInt(unwrapped);
  if (typeof unwrapped === "boolean") return unwrapped ? 1n : 0n;
  throw new Error(`No se pudo convertir a BigInt: ${formatUnknownForLog(unwrapped)}`);
}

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
    sender: String(unwrapPlutusField(fields[0])),
    recipient: String(unwrapPlutusField(fields[1])),
    totalAmount: toBigIntField(fields[2]),
    claimedAmount: toBigIntField(fields[3]),
    startTimeMs: toBigIntField(fields[4]),
    endTimeMs: toBigIntField(fields[5]),
    cliffTimeMs: toBigIntField(fields[6]),
    cancelable: fromPlutusBool(unwrapPlutusField(fields[7])),
  };
}

export function serializeStreamRedeemer(redeemer: StreamRedeemer) {
  if (redeemer.kind === "Claim") {
    return mConStr0([redeemer.amount]);
  }
  return mConStr1([]);
}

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

export function sumLovelace(utxos: UTxO[]): bigint {
  return utxos.reduce((acc, u) => {
    const lovelaceAsset = u.output.amount.find((a) => a.unit === "lovelace");
    return acc + BigInt(lovelaceAsset ? lovelaceAsset.quantity : "0");
  }, 0n);
}

export class StreamVaultClient {
  readonly fetcher?: IFetcher;
  readonly submitter?: ISubmitter;
  readonly builder: TxBuilder;
  readonly networkId: 0 | 1;
  readonly scriptCode: string;
  readonly scriptHash: string;
  readonly scriptAddress: string;

  constructor(config: StreamVaultClientConfig) {
    this.fetcher = config.fetcher;
    this.submitter = config.submitter;
    this.networkId = config.networkId ?? 0;
    const validator = getStreamVaultValidator();
    this.scriptCode = validator.compiledCode;
    this.scriptHash = getStreamVaultScriptHash();
    this.scriptAddress = getStreamVaultAddress(this.networkId);
    this.builder = config.txBuilder ?? (() => {
      const network: NetworkInput = this.networkId === 1 ? "mainnet" : "preprod";
      const provider = config.provider ?? (this.fetcher as unknown);
      return new TxBuilder({
        network,
        ...(provider ? { provider: provider as never } : {}),
        ...(this.submitter ? { submitter: this.submitter } : {}),
      });
    })();
  }

  buildCreateStreamTx = async (params: CreateStreamParams): Promise<BuiltTx> => {
    if (params.totalAmountLovelace <= 0n) {
      throw new Error("totalAmountLovelace must be greater than 0");
    }
    if (params.endTimeMs < params.startTimeMs) {
      throw new Error("endTimeMs cannot be earlier than startTimeMs");
    }

    const initialDatum: StreamDatum = {
      sender: params.senderPkh,
      recipient: params.recipientPkh,
      totalAmount: params.totalAmountLovelace,
      claimedAmount: 0n,
      startTimeMs: params.startTimeMs,
      endTimeMs: params.endTimeMs,
      cliffTimeMs: params.cliffTimeMs,
      cancelable: params.cancelable,
    };

    return this.builder.build(
      [
        output({
          address: this.scriptAddress,
          value: { lovelace: params.totalAmountLovelace },
          datum: {
            type: "inline",
            data: serializeStreamDatum(initialDatum),
          },
          label: "streamVaultCreate",
        }),
      ],
      { payer: params.payer },
    );
  };

  buildClaimStreamTx = async (params: ClaimStreamParams): Promise<BuiltTx> => {
    if (params.amountLovelace <= 0n) {
      throw new Error("amountLovelace must be greater than 0");
    }

    const claimInfo = calculateClaimableAmount(params.datum, params.nowMs);
    if (params.amountLovelace > claimInfo.claimable) {
      throw new Error(
        `Requested amount (${params.amountLovelace}) exceeds claimable vested (${claimInfo.claimable})`,
      );
    }

    const lockedLovelace = sumLovelace([params.streamUtxo]);
    const remainingLocked = lockedLovelace - params.amountLovelace;
    if (remainingLocked < 0n) {
      throw new Error("Insufficient locked lovelace in stream UTxO");
    }

    const newClaimed = params.datum.claimedAmount + params.amountLovelace;
    const isFullClaim = newClaimed === params.datum.totalAmount;

    const txOutputs = isFullClaim
      ? [
          output({
            address: params.recipientAddress,
            value: { lovelace: params.amountLovelace },
            label: "streamVaultClaimFinal",
          }),
        ]
      : [
          output({
            address: params.recipientAddress,
            value: { lovelace: params.amountLovelace },
            label: "streamVaultClaimPartial",
          }),
          output({
            address: this.scriptAddress,
            value: { lovelace: remainingLocked },
            datum: {
              type: "inline",
              data: serializeStreamDatum({
                ...params.datum,
                claimedAmount: newClaimed,
              }),
            },
            label: "streamVaultContinuing",
          }),
        ];

    const signers = params.requiredSigners ?? [params.recipientPkh];
    const invalidBefore =
      params.invalidBeforeSlot ?? Math.max(0, Math.floor(Number(params.nowMs) / 1000));

    return this.builder.build(
      [
        spend.plutus({
          utxo: params.streamUtxo,
          script: {
            code: this.scriptCode,
            version: STREAM_VAULT_LANGUAGE_VERSION,
          },
          redeemer: {
            data: serializeStreamRedeemer({
              kind: "Claim",
              amount: params.amountLovelace,
            }),
          },
          label: "streamVaultSpendClaim",
        }),
        ...txOutputs,
      ],
      {
        payer: params.recipientWallet,
        requiredSigners: signers,
        invalidBefore,
      } as never,
    );
  };

  buildCancelStreamTx = async (params: CancelStreamParams): Promise<BuiltTx> => {
    if (!params.datum.cancelable) {
      throw new Error("Stream is not cancelable");
    }

    const lockedLovelace = sumLovelace([params.streamUtxo]);
    const split = calculateCancellationSplit(
      params.datum,
      lockedLovelace,
      params.nowMs,
    );

    const payouts = [];
    if (split.recipientPayout > 0n) {
      payouts.push(
        output({
          address: params.recipientAddress,
          value: { lovelace: split.recipientPayout },
          label: "streamVaultCancelRecipient",
        }),
      );
    }
    if (split.senderRefund > 0n) {
      payouts.push(
        output({
          address: params.senderAddress,
          value: { lovelace: split.senderRefund },
          label: "streamVaultCancelRefund",
        }),
      );
    }

    const signers = params.requiredSigners ?? [params.senderPkh];
    const invalidBefore =
      params.invalidBeforeSlot ?? Math.max(0, Math.floor(Number(params.nowMs) / 1000));

    return this.builder.build(
      [
        spend.plutus({
          utxo: params.streamUtxo,
          script: {
            code: this.scriptCode,
            version: STREAM_VAULT_LANGUAGE_VERSION,
          },
          redeemer: {
            data: serializeStreamRedeemer({ kind: "Cancel" }),
          },
          label: "streamVaultSpendCancel",
        }),
        ...payouts,
      ],
      {
        payer: params.senderWallet,
        requiredSigners: signers,
        invalidBefore,
      } as never,
    );
  };
}
