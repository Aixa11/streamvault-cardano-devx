import { existsSync } from "node:fs";
import { output, spend } from "@meshsdk/core";
import { createGiftCardContractFromEnv, loadEnv } from "./node.js";
import {
  deserializeStreamDatum,
  getStreamVaultAddress,
  getStreamVaultHashReport,
  serializeStreamDatum,
  serializeStreamRedeemer,
  STREAM_VAULT_LANGUAGE_VERSION,
  StreamVaultClient,
  sumLovelace,
} from "./streamVault.js";

function resolveEnvCandidates(): string[] {
  return ["./.env.local", "./off-chain/.env.local", "../.env", "./.env", "./off-chain/.env"].filter((p) => existsSync(p));
}

function getFlagValue(argv: string[], name: string): string | undefined {
  const idx = argv.indexOf(name);
  if (idx !== -1 && argv[idx + 1]) return argv[idx + 1];
  const eq = argv.find((a) => a.startsWith(name + "="));
  return eq ? eq.slice(name.length + 1) : undefined;
}

async function runAttacks(send: boolean, txHashFilter?: string) {
  const envFiles = resolveEnvCandidates();
  const envRes = loadEnv(envFiles.length > 0 ? envFiles : undefined);
  if (!envRes.ok) throw new Error(`Configuracion incompleta: ${envRes.missing.join(", ")}`);
  const { wallet, provider } = await createGiftCardContractFromEnv({ env: envRes.env });
  const client = new StreamVaultClient({ fetcher: provider, submitter: provider, networkId: envRes.env.networkId });
  const hashReport = getStreamVaultHashReport(envRes.env.networkId);
  const scriptAddress = getStreamVaultAddress(envRes.env.networkId);
  const fetcher = provider as unknown as { fetchAddressUTxOs: (addr: string) => Promise<Array<{ input: { txHash: string; outputIndex: number }; output: { plutusData?: string; amount: Array<{ unit: string; quantity: string }> } }>> };
  const utxos = await fetcher.fetchAddressUTxOs(scriptAddress);
  if (!utxos || utxos.length === 0) throw new Error(`No hay UTxOs en ${scriptAddress}`);
  const targetUtxo = txHashFilter ? utxos.find((u) => u.input.txHash === txHashFilter) ?? utxos[0] : utxos[0];
  if (!targetUtxo.output.plutusData) throw new Error("El UTxO objetivo no tiene inline datum");
  const datum = deserializeStreamDatum(targetUtxo.output.plutusData);
  const locked = sumLovelace([targetUtxo as never]);
  const walletAddr = await wallet.getChangeAddress();
  console.log("=== StreamVault Preprod Adversarial Suite ===");
  console.log("Mode:", send ? "LIVE SUBMIT (--send)" : "SAFE DRY-RUN");
  console.log("Script Hash:", hashReport.computedHash);
  console.log("Target UTxO:", `${targetUtxo.input.txHash}#${targetUtxo.input.outputIndex} (${locked} lovelace)`);
  const scenarios = [
    { id: "1. Over-claim above vested/locked", guard: "stream_vault.ak within_vested && within_total", build: () => client.builder.build([spend.plutus({ utxo: targetUtxo as never, script: { code: client.scriptCode, version: STREAM_VAULT_LANGUAGE_VERSION }, redeemer: { data: serializeStreamRedeemer({ kind: "Claim", amount: locked * 10n }) }, label: "atkOverClaim" }), output({ address: walletAddr, value: { lovelace: locked * 10n } })], { payer: wallet }) },
    { id: "2. Tampered continuing datum", guard: "stream_vault.ak datum_ok", build: () => client.builder.build([spend.plutus({ utxo: targetUtxo as never, script: { code: client.scriptCode, version: STREAM_VAULT_LANGUAGE_VERSION }, redeemer: { data: serializeStreamRedeemer({ kind: "Claim", amount: 1_000_000n }) }, label: "atkDatum" }), output({ address: walletAddr, value: { lovelace: 1_000_000n } }), output({ address: scriptAddress, value: { lovelace: locked > 1_000_000n ? locked - 1_000_000n : 1_000_000n }, datum: { type: "inline", data: serializeStreamDatum({ ...datum, totalAmount: datum.totalAmount + 9_000_000n }) } })], { payer: wallet }) },
    { id: "3. Unauthorized cancel", guard: "stream_vault.ak signed_by(tx, datum.sender)", build: () => client.builder.build([spend.plutus({ utxo: targetUtxo as never, script: { code: client.scriptCode, version: STREAM_VAULT_LANGUAGE_VERSION }, redeemer: { data: serializeStreamRedeemer({ kind: "Cancel" }) }, label: "atkCancel" }), output({ address: walletAddr, value: { lovelace: locked } })], { payer: wallet }) }
  ];
  for (const s of scenarios) {
    console.log(`\n--- ${s.id} (${s.guard}) ---`);
    try { const built = await s.build(); if (!send) { console.log("Dry-run built OK."); continue; } const signed = await built.sign(); const submitted = await signed.submit(); console.warn("UNEXPECTED SUCCESS:", submitted); } catch (err) { console.log("Rejected as expected:", (err instanceof Error ? err.message : String(err)).split("\n")[0]); }
  }
}
const args = process.argv.slice(2);
runAttacks(args.includes("--send"), getFlagValue(args, "--tx-hash")).catch((e) => { console.error(e); process.exit(1); });
