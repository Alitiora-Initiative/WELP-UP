# WELP UP Privacy Policy

**Version 2.0 · Updated 13 December 2026**

This policy describes information processed by the WELP UP application. It is a product disclosure and should be reviewed for compliance with the laws applicable to the operator and users.

## 1. Public blockchain information

Solana wallet addresses, token balances, mint and pool accounts, and transaction signatures are public by design. When a user connects a wallet or opens a wallet-linked feature, WELP may query public account and transaction data through the configured Solana RPC provider. WELP does not make public blockchain data private.

## 2. Wallet keys

WELP does not ask users to provide seed phrases, recovery phrases or wallet private keys. Transaction signing is performed by the user's connected Wallet Standard or Trust Wallet provider. WELP does not operate a server-side wallet signer and does not require a \`PARTNER_PRIVATE_KEY\`.

## 3. Token metadata and uploaded files

When a creator submits a token image and metadata, the application validates the file and may request a short-lived Pinata upload URL. The image is uploaded directly from the browser to Pinata and the metadata document is pinned using the existing server-side Pinata credential. Content pinned to IPFS may be publicly accessible and persist beyond the user's session. Do not upload personal, confidential or unlawful content.

## 4. Service telemetry and providers

The application may process request logs, error details, basic browser and network metadata, RPC responses and product analytics needed to operate and secure the Service. Solana RPC, Helius, DEX Screener, Pinata, Vercel and other providers may independently process requests under their own policies and terms.

## 5. Retention and sharing

WELP does not need a user database for the current pool read model. Public wallet and transaction data remains available on Solana according to the blockchain's design. Service logs may be retained by infrastructure providers for their operational and security periods. WELP does not sell wallet private keys or seed phrases and does not receive them through supported wallet-signing flows.

## 6. Security

Users should keep wallet recovery phrases private, verify the official site URL, check the selected cluster and review every wallet transaction. Do not enter wallet secrets into a website or send them to support.

## 7. Changes

This policy may be updated as the application and providers change. The version and update date at the top identify the current publication.