# WELP UP — Privacy Policy

**Last updated:** 14 December 2026  
**Service:** https://welpup.fun

This policy describes information processed by the current Meteora DBC launchpad interface. It should be reviewed by qualified privacy counsel before being treated as a final legal notice.

## 1. Information processed

WELP does not require an account, password, seed phrase or wallet private key. When a user connects a wallet and opens the portfolio page, the public wallet address is used to request public SOL and token-account information from Solana RPC through the launchpad service.

When a user searches pools or opens token details, the application requests public pool, mint, transaction, holder and fee data from Solana RPC/Helius. These are public blockchain records and may be independently visible on-chain.

## 2. Creator metadata and IPFS

The creator studio processes the token name, ticker, description, optional social URLs and selected logo image to prepare a public metadata record. The image is uploaded to Pinata using a short-lived signed URL. The metadata JSON is pinned using the server-side `PINATA_JWT` credential.

Do not include private or sensitive personal information in a token name, description, image, website or social link. Public IPFS content may remain accessible through third-party gateways after publication.

## 3. Service providers

The current application uses Solana public RPC and/or Helius for public blockchain account, transaction and asset metadata reads; DEX Screener for a public SOL/USD reference price; Pinata for creator image and metadata storage; and Vercel or the configured hosting provider to serve the application and process server requests.

These providers may process request metadata under their own terms and privacy notices. The application does not send wallet private keys or seed phrases to these services.

## 4. Logs and security

The hosting platform and service providers may generate operational logs such as request time, endpoint, response status, IP/network metadata and error information. Access is limited by the configured provider controls. Exact retention periods depend on hosting and provider account settings.

## 5. Cookies and local storage

The current interface may use browser local storage for display preferences. It does not require browser storage to hold wallet secrets. A wallet's own browser extension or mobile application controls its connection and signing prompts.

## 6. Data sharing and user choices

WELP does not sell wallet credentials or seed phrases. Public wallet addresses and on-chain activity are public blockchain information, not private account records. Users can disconnect their wallet using the wallet control. Disconnecting does not erase public blockchain data or public IPFS metadata already published.

## 7. Privacy requests and updates

A secure privacy-request contact channel must be published and verified by the service operator before account-level personal-data features are introduced. This release does not provide user accounts or an account dashboard. This policy may be updated when service providers, data flows or product capabilities change.
