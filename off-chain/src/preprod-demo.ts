import { existsSync } from "fs";
import {
  loadEnv,
  createGiftCardContractFromEnv,
} from "./node.js";
import {
  StreamVaultClient,
  deserializeStreamDatum,
  calculateClaimableAmount,
  calculateCancellationSplit,
  sumLovelace as sumStreamLovelace,
  getStreamVaultAddress,
  getStreamVaultScriptHash,
  calculateVestedAmount,
  sumLovelace,
  type StreamDatum,
} from "./streamVault.js";

const BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

function bech32DecodePayload(bech32: string): Uint8Array {
  const lower = bech32.trim().toLowerCase();
  const sep = lower.lastIndexOf("1");
  if (sep <= 0) throw new Error(`Dirección bech32 inválida: ${bech32}`);
  const dataPart = lower.slice(sep + 1);
  if (dataPart.length <= 6) throw new Error(`Payload bech32 demasiado corto: ${bech32}`);

  const values: number[] = [];
  for (let i = 0; i < dataPart.length - 6; i++) {
    const idx = BECH32_CHARSET.indexOf(dataPart[i]);
    if (idx < 0) throw new Error(`Carácter bech32 inválido: ${dataPart[i]}`);
    values.push(idx);
  }

  let acc = 0;
  let bits = 0;
  const bytes: number[] = [];
  for (const v of values) {
    acc = (acc << 5) | v;
    bits += 5;
    while (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

function addressToPubKeyHash(bech32Address: string): string {
  const payload = bech32DecodePayload(bech32Address);
  // Header byte (1 byte) + payment credential (28 bytes) = bytes 1..29
  if (payload.length < 29) {
    throw new Error(`La dirección no contiene un payment key hash de 28 bytes: ${bech32Address}`);
  }
  return Buffer.from(payload.slice(1, 29)).toString("hex");
}

function parseArgs(argv: string[]) {
  const flags = new Set(argv.filter((a) => a.startsWith("--")));
  const positional = argv.filter((a) => !a.startsWith("--"));
  return {
    action: positional[0] ?? "info",
    send: flags.has("--send"),
    positional: positional.slice(1),
  };
}

function resolveEnvCandidates(): string[] {
  const candidates = [
    "./.env.local",
    "./off-chain/.env.local",
    "../.env",
    "./.env",
    "./off-chain/.env",
  ];
  return candidates.filter((p) => existsSync(p));
}

async function getContext() {
  const envFiles = resolveEnvCandidates();
  const envRes = loadEnv(envFiles.length > 0 ? envFiles : undefined);
  if (!envRes.ok) {
    throw new Error(
      `Configuración incompleta (.env.local / DEMETER_API_KEY o INDEXER_URL / MNEMONIC): ${envRes.missing.join(", ")}`
    );
  }

  const { wallet, provider } = await createGiftCardContractFromEnv({
    env: envRes.env,
  });

  const client = new StreamVaultClient({
    fetcher: provider,
    submitter: provider,
    networkId: envRes.env.networkId,
  });

  return { env: envRes.env, provider, wallet, client };
}

async function runInfo() {
  const { env, wallet } = await getContext();
  const walletAddr = await wallet.getChangeAddress();
  const utxos = await wallet.getUtxos();
  const totalLovelace = sumLovelace(utxos);

  console.log("=== StreamVault Preprod Status ===");
  console.log("Network:          ", env.network);
  console.log("Script Hash:      ", getStreamVaultScriptHash());
  console.log("Script Address:   ", getStreamVaultAddress(env.networkId));
  console.log("Wallet Address:   ", walletAddr);
  console.log("Wallet PKH:       ", addressToPubKeyHash(walletAddr));
  console.log("UTxOs Count:      ", utxos.length);
  console.log("Wallet Balance:   ", `${totalLovelace} lovelace (${Number(totalLovelace) / 1_000_000} tADA)`);
}

async function runCreateDemo(send: boolean) {
  const { env, wallet, client } = await getContext();
  const senderAddress = await wallet.getChangeAddress();
  const senderPkh = addressToPubKeyHash(senderAddress);
  const recipientPkh = senderPkh; // Para demo rápida podés usar el PKH de otro destinatario

  const nowMs = BigInt(Math.floor(Date.now()));
  const startTimeMs = nowMs + 60_000n;
  const cliffTimeMs = nowMs + 120_000n;
  const endTimeMs = nowMs + 3_600_000n;
  const totalAmountLovelace = 5_000_000n;

  console.log("=== StreamVault Create Stream ===");
  console.log("Mode:             ", send ? "LIVE SUBMIT (--send)" : "DRY-RUN (agregá --send para enviar)");
  console.log("Sender Address:   ", senderAddress);
  console.log("Sender PKH:       ", senderPkh);
  console.log("Total Amount:     ", `${totalAmountLovelace} lovelace`);

  if (!send) {
    console.log("Dry-run OK. Cuando tengas tADA en tu wallet, ejecutá con --send.");
    return;
  }

  const built = await client.buildCreateStreamTx({
    payer: wallet,
    senderPkh,
    recipientPkh,
    totalAmountLovelace,
    startTimeMs,
    endTimeMs,
    cliffTimeMs,
    cancelable: true,
  });

  const signed = await built.sign();
  const txHash = await signed.submit();
  console.log("Stream creado en preprod. TxHash:", txHash);
  console.log("Network:", env.network, "| ScriptAddress:", getStreamVaultAddress(env.networkId));
}

function runMathPreview() {
  const nowMs = BigInt(Math.floor(Date.now()));
  const sampleDatum = {
    sender: "00".repeat(28),
    recipient: "11".repeat(28),
    totalAmount: 10_000_000n,
    claimedAmount: 2_000_000n,
    startTimeMs: nowMs - 600_000n,
    endTimeMs: nowMs + 1_800_000n,
    cliffTimeMs: nowMs - 300_000n,
    cancelable: true,
  } as unknown as StreamDatum;

  const vested = calculateVestedAmount(sampleDatum, nowMs);
  const claimInfo = calculateClaimableAmount(sampleDatum, nowMs);
  const split = calculateCancellationSplit(sampleDatum, 8_000_000n, nowMs);

  console.log("=== StreamVesting Math Preview ===");
  console.log("Vested now:       ", vested.toString(), "lovelace");
  console.log("Claimable now:    ", claimInfo.claimable.toString(), "lovelace");
  console.log("Remaining after:  ", claimInfo.remainingAfterFullClaim.toString(), "lovelace");
  console.log("Cancel split:     ", {
    recipientPayout: split.recipientPayout.toString(),
    senderRefund: split.senderRefund.toString(),
  });
}


function getFlagValue(argv: string[], name: string): string | undefined {
  const idx = argv.indexOf(name);
  if (idx !== -1 && argv[idx + 1]) return argv[idx + 1];
  const eq = argv.find((a) => a.startsWith(name + "="));
  return eq ? eq.slice(name.length + 1) : undefined;
}

async function pickScriptStreamUtxo(provider: any, scriptAddress: string, txHashFilter?: string) {
  const utxos = await provider.fetchAddressUTxOs(scriptAddress);
  if (!utxos || utxos.length === 0) {
    throw new Error(`No hay UTxOs en la dirección del script: ${scriptAddress}`);
  }
  if (txHashFilter) {
    const match = utxos.find((u: any) => (u?.input?.txHash ?? u?.txHash) === txHashFilter);
    if (!match) {
      throw new Error(`No se encontró UTxO con txHash ${txHashFilter} en ${scriptAddress}`);
    }
    return match;
  }
  return utxos[0];
}

async function runClaim(send: boolean, argv: string[]) {
  const { env, provider, wallet, client } = await getContext();
  const txHashFilter = getFlagValue(argv, "--tx-hash");
  const nowRaw = getFlagValue(argv, "--now-ms");
  const amountRaw = getFlagValue(argv, "--amount");
  const nowMs = nowRaw ? BigInt(nowRaw) : BigInt(Date.now());

  const scriptAddress = getStreamVaultAddress(env.networkId);
  const utxo = await pickScriptStreamUtxo(provider, scriptAddress, txHashFilter);
  const plutusData = utxo?.output?.plutusData;
  if (!plutusData) {
    throw new Error("El UTxO del script no tiene inline plutusData.");
  }

  const datum = deserializeStreamDatum(plutusData);
  const claimInfo = calculateClaimableAmount(datum, nowMs);
  const amountLovelace = amountRaw ? BigInt(amountRaw) : claimInfo.claimable;

  const recipientAddress = await wallet.getChangeAddress();
  const recipientPkh = addressToPubKeyHash(recipientAddress);

  console.log("=== StreamVault Claim Stream ===");
  console.log("Mode:             ", send ? "LIVE SUBMIT (--send)" : "DRY-RUN (agregá --send para enviar)");
  console.log("Script Address:   ", scriptAddress);
  console.log("UTxO:             ", `${utxo.input.txHash}#${utxo.input.outputIndex}`);
  console.log("Locked (lov):     ", sumStreamLovelace([utxo]).toString());
  console.log("Vested (lov):     ", claimInfo.vested.toString());
  console.log("Claimable (lov):  ", claimInfo.claimable.toString());
  console.log("Amount to claim:  ", amountLovelace.toString());
  console.log("Recipient PKH:    ", recipientPkh);

  if (!send) {
    console.log("Dry-run OK. Si amountLovelace > 0 y coincide con la ventana temporal, podés ejecutar con --send.");
    return;
  }

  const built = await client.buildClaimStreamTx({
    recipientWallet: wallet,
    recipientAddress,
    recipientPkh,
    streamUtxo: utxo,
    datum,
    amountLovelace,
    nowMs,
  });

  const signed = await built.sign();
  const txHash = await signed.submit();
  console.log("Claim enviado en preprod. TxHash:", txHash);
}

async function runCancel(send: boolean, argv: string[]) {
  const { env, provider, wallet, client } = await getContext();
  const txHashFilter = getFlagValue(argv, "--tx-hash");
  const nowRaw = getFlagValue(argv, "--now-ms");
  const nowMs = nowRaw ? BigInt(nowRaw) : BigInt(Date.now());

  const scriptAddress = getStreamVaultAddress(env.networkId);
  const utxo = await pickScriptStreamUtxo(provider, scriptAddress, txHashFilter);
  const plutusData = utxo?.output?.plutusData;
  if (!plutusData) {
    throw new Error("El UTxO del script no tiene inline plutusData.");
  }

  const datum = deserializeStreamDatum(plutusData);
  const lockedLovelace = sumStreamLovelace([utxo]);
  const split = calculateCancellationSplit(datum, lockedLovelace, nowMs);

  const senderAddress = await wallet.getChangeAddress();
  const senderPkh = addressToPubKeyHash(senderAddress);
  const recipientAddress = senderAddress;

  console.log("=== StreamVault Cancel Stream ===");
  console.log("Mode:             ", send ? "LIVE SUBMIT (--send)" : "DRY-RUN (agregá --send para enviar)");
  console.log("Script Address:   ", scriptAddress);
  console.log("UTxO:             ", `${utxo.input.txHash}#${utxo.input.outputIndex}`);
  console.log("Locked (lov):     ", lockedLovelace.toString());
  console.log("Cancelable:       ", datum.cancelable);
  console.log("Recipient payout: ", split.recipientPayout.toString());
  console.log("Sender refund:    ", split.senderRefund.toString());
  console.log("Sender PKH:       ", senderPkh);

  if (!send) {
    console.log("Dry-run OK. Verificá los montos y ejecutá con --send para enviar en preprod.");
    return;
  }

  const built = await client.buildCancelStreamTx({
    senderWallet: wallet,
    senderAddress,
    senderPkh,
    recipientAddress,
    streamUtxo: utxo,
    datum,
    nowMs,
  });

  const signed = await built.sign();
  const txHash = await signed.submit();
  console.log("Cancel enviado en preprod. TxHash:", txHash);
}

async function main() {
  const { action, send } = parseArgs(process.argv.slice(2));
  switch (action) {
    case "info":
      await runInfo();
      break;
    case "create-demo":
      await runCreateDemo(send);
      break;
    case "math":
      runMathPreview();
      break;
    case "claim":
      await runClaim(send, process.argv.slice(3));
      break;
    case "cancel":
      await runCancel(send, process.argv.slice(3));
      break;
    default:
      console.log("Comandos disponibles: info | create-demo [--send] | claim [--tx-hash <hash>] [--amount <lov>] [--now-ms <ms>] [--send] | cancel [--tx-hash <hash>] [--now-ms <ms>] [--send] | math");
  }
}

main().catch((err) => {
  console.error("Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
