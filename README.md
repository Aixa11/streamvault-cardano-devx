# StreamVault (Cardano DevX)

Protocolo de streaming y vesting lineal en Cardano (**Plutus V3 / Aiken**) con SDK off-chain en TypeScript / MeshJS y CLI de demostración en **Cardano Preprod** (`networkId = 0`).

## Estado actual en Cardano Preprod

- **Red:** Preprod (`networkId = 0`)
- **Dirección del script (`scriptAddress`):** `addr_test1wrw8kyfjyhusjpw4pme4pavgtr2a4mun90drel6ep3cgmqqqy53xx`
- **Wallet de prueba (`sender` / `recipient` en demo):** `addr_test1qrswns27spahnuw93824a6rd4ele9hs0gjctwswn7hhtegjjkdez2e7466u4ljfunsz96xe6cqw8tcfw223ax9p8sxkqx5pd8m` (`pkh: e0e9c15e807b79f1c589d55ee86dae7f92de0f44b0b741d3f5eebca2`)
- **Tx de creación de stream (5 tADA / `5000000` lovelace):** `f668662a4040f4681aa172dfa646eb5aa276fdd99d06f2365789db0bfc43ee71` (`fee: 171881` lovelace)
- **Tx de creación previa de referencia:** `9569b5f363aa715c9ffe2a565b6957499c09cc7a25b3ac8f89ed1c2af6c08eaa`

## Compilación y pruebas

Ejecutar en la raíz del proyecto:

- `just build`
- `(cd off-chain && npm test)`

## Comandos CLI (`preprod-demo.ts`)

Definir la variable de entorno del CLI y ejecutar las sub-órdenes:

- `DEMO_CLI="NODE_PATH=./off-chain/node_modules ./off-chain/node_modules/.bin/tsx off-chain/src/preprod-demo.ts"`
- `eval "$DEMO_CLI info"`
- `eval "$DEMO_CLI create-demo"`
- `eval "$DEMO_CLI create-demo --send"`
- `eval "$DEMO_CLI claim --tx-hash f668662a4040f4681aa172dfa646eb5aa276fdd99d06f2365789db0bfc43ee71"`
- `eval "$DEMO_CLI claim --tx-hash f668662a4040f4681aa172dfa646eb5aa276fdd99d06f2365789db0bfc43ee71 --send"`
- `eval "$DEMO_CLI cancel --tx-hash f668662a4040f4681aa172dfa646eb5aa276fdd99d06f2365789db0bfc43ee71"`
- `eval "$DEMO_CLI cancel --tx-hash f668662a4040f4681aa172dfa646eb5aa276fdd99d06f2365789db0bfc43ee71 --send"`
