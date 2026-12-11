import { describe, expect, it } from "vitest";
import {
  calculateCancellationSplit,
  calculateClaimableAmount,
  calculateVestedAmount,
  getStreamVaultAddress,
  getStreamVaultScriptHash,
  serializeStreamDatum,
  serializeStreamRedeemer,
  StreamVaultClient,
  type StreamDatum,
} from "./streamVault.js";

const baseStream: StreamDatum = {
  sender: "11111111111111111111111111111111111111111111111111111111",
  recipient: "22222222222222222222222222222222222222222222222222222222",
  totalAmount: 100_000_000n,
  claimedAmount: 0n,
  startTimeMs: 1_000n,
  endTimeMs: 5_000n,
  cliffTimeMs: 1_500n,
  cancelable: true,
};

describe("streamVault off-chain helpers", () => {
  it("derives script hash and testnet address from bundled blueprint", () => {
    const hash = getStreamVaultScriptHash();
    const addr = getStreamVaultAddress(0);
    expect(hash).toMatch(/^[0-9a-f]{56}$/);
    expect(addr.startsWith("addr_test1")).toBe(true);
  });

  it("computes linear vesting respecting cliff and end boundaries", () => {
    expect(calculateVestedAmount(baseStream, 1_499n)).toBe(0n);
    expect(calculateVestedAmount(baseStream, 3_000n)).toBe(50_000_000n);
    expect(calculateVestedAmount(baseStream, 5_000n)).toBe(100_000_000n);
    expect(calculateVestedAmount(baseStream, 9_999n)).toBe(100_000_000n);
  });

  it("computes claimable and cancellation split accurately", () => {
    const claimInfo = calculateClaimableAmount(
      { ...baseStream, claimedAmount: 20_000_000n },
      3_000n,
    );
    expect(claimInfo.vested).toBe(50_000_000n);
    expect(claimInfo.claimable).toBe(30_000_000n);
    expect(claimInfo.remainingAfterFullClaim).toBe(50_000_000n);

    const split = calculateCancellationSplit(baseStream, 100_000_000n, 3_000n);
    expect(split.recipientPayout).toBe(50_000_000n);
    expect(split.senderRefund).toBe(50_000_000n);
  });

  it("serializes StreamDatum and StreamRedeemer cleanly", () => {
    const datumData = serializeStreamDatum(baseStream) as { fields?: unknown[] };
    expect(Array.isArray(datumData.fields)).toBe(true);
    expect(datumData.fields?.length).toBe(8);

    const claimRed = serializeStreamRedeemer({ kind: "Claim", amount: 15_000_000n }) as {
      fields?: unknown[];
    };
    expect(Array.isArray(claimRed.fields)).toBe(true);
    expect(claimRed.fields?.length).toBe(1);

    const cancelRed = serializeStreamRedeemer({ kind: "Cancel" }) as {
      fields?: unknown[];
    };
    expect(Array.isArray(cancelRed.fields)).toBe(true);
    expect(cancelRed.fields?.length).toBe(0);
  });

  it("initializes StreamVaultClient and rejects invalid claim/cancel requests", async () => {
    const dummyFetcher = {} as never;
    const dummySubmitter = {} as never;
    const client = new StreamVaultClient({
      fetcher: dummyFetcher,
      submitter: dummySubmitter,
      networkId: 0,
    });

    expect(client.scriptAddress.startsWith("addr_test1")).toBe(true);

    const dummyUtxo = {
      input: { txHash: "aa".repeat(32), outputIndex: 0 },
      output: {
        address: client.scriptAddress,
        amount: [{ unit: "lovelace", quantity: "100000000" }],
      },
    } as never;

    await expect(
      client.buildClaimStreamTx({
        recipientWallet: {} as never,
        recipientAddress: "addr_test1qz2fxv2umyHzK95tr",
        recipientPkh: baseStream.recipient,
        streamUtxo: dummyUtxo,
        datum: baseStream,
        amountLovelace: 10_000_000n,
        nowMs: 1_200n,
      }),
    ).rejects.toThrow();

    await expect(
      client.buildCancelStreamTx({
        senderWallet: {} as never,
        senderAddress: "addr_test1qz2fxv2umyHzK95tr",
        senderPkh: baseStream.sender,
        recipientAddress: "addr_test1qz2fxv2umyHzK95tr",
        streamUtxo: dummyUtxo,
        datum: { ...baseStream, cancelable: false },
        nowMs: 3_000n,
      }),
    ).rejects.toThrow();
  });
});
