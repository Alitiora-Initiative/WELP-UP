# WELP UP — Privacy Policy

**Last updated:** 28 December 2026  
**Service:** https://welpup.fun

This policy describes information processed by the current Meteora DBC launchpad interface. It should be reviewed by qualified privacy counsel before being treated as a final legal notice.

## 1. Information processed

WELP does not require a user account or password and does not ask for a wallet seed phrase or private key. When a user connects a wallet and opens Portfolio, the connected public wallet address is used to request public SOL and token-account information from Solana RPC through the launchpad service.

When a user searches pools or opens Token Details, the application requests public pool, mint, transaction, holder, authority and fee data from Solana RPC and/or Helius. These are public blockchain records and may be independently visible on-chain. WELP uses the mint address of a verified WELP pool to request supplementary read-only market context from external data providers; those market results may describe a different pool or venue.

## 2. Creator metadata and IPFS

The Creator Studio processes the token name, ticker, description, optional social URLs and selected logo image to prepare a public token metadata record. The image is uploaded to Pinata using a short-lived signed URL. The metadata JSON is pinned using the server-side `PINATA_JWT` credential.

Do not include private or sensitive personal information in a token name, description, image, website or social link. Public IPFS content may remain accessible through third-party gateways after publication, including if a creator later removes the content from a local browser draft or WELP interface.

## 3. Service providers and external market data

The current application uses:

- **Solana public RPC and Helius** for public blockchain account, transaction, pool, token and asset-metadata reads.
- **Jupiter Price API v3** for a read-only last-qualifying-trade price reference and related token-price context. It is not an executable swap quote.
- **DEX Screener** for public Solana token-pair, liquidity, volume and price context, including the public SOL/USD reference used by the directory. A selected token pair may be on a different venue or pool from WELP's DBC pool.
- **GeckoTerminal** for external Solana pool discovery and OHLCV context. The selected external pool and its candles may differ from WELP's DBC pool and are labelled separately.
- **Pinata** for creator image and metadata storage on public IPFS.
- **Vercel or the configured hosting provider** to serve the application and process server requests.

Jupiter, DEX Screener and GeckoTerminal data is requested server-side after WELP verifies the mint and pool. It is supplementary market context; it does not replace on-chain DBC reserves or authorize a trade. Stryke is not queried or integrated in this release.

These providers may process request metadata, including public mint or pool identifiers and request/network information, under their own terms and privacy notices. WELP does not send wallet private keys or seed phrases to these providers.

## 4. Logs and security

The hosting platform and service providers may generate operational logs such as request time, endpoint, response status, IP/network metadata and error information. Access is limited by the configured provider controls. Exact retention periods depend on hosting and provider account settings.

## 5. Browser storage

WELP uses browser `localStorage` for convenience and recovery features. These records remain in the browser profile on the device where they were created; they are not a WELP user-account database.

The current local records include. The previous unscoped v1 creator draft key is no longer restored, because WELP cannot safely attribute an old shared-browser draft to a wallet; it is not copied into any wallet's v2 entry:

- **Creator launch draft** (`welpup:creator-launch-draft:v2:<cluster>:<wallet-address>`): token name, ticker, description, social URLs, selected Blitz/Titan tier, supply, decimals, anti-sniper duration and decay mode, ending-fee choice, first-buy amount, and the state/URLs for already-pinned public image and metadata. Each draft is stored under the connected public wallet address and network; the Creator Studio restores only the entry matching the currently connected wallet. A successful launch clears that wallet's draft.
- **Saved coins** (`welp-saved-coins`): the public mint addresses a user has bookmarked.
- **Price alerts** (`welp-saved-coin-price-alerts`): a saved mint address, target USD price, last observed USD price and whether the target has been triggered.
- **Uncertain partner-config submission recovery** (`welp_mainnet_config_uncertain_submission`): the tier, public transaction signature, PoolConfig address and timestamp associated with an uncertain submission outcome. This helps the interface reconcile a transaction; it is not a wallet key or signing credential and is cleared when the finalized configuration is verified.

The Creator Studio does **not** persist live transaction quotes, temporary mint keypairs or prepared transaction drafts in this local draft. Wallet-scoped drafts stay in the same browser profile and do not sync across devices or browsers. They are not uploaded to a WELP account database or published on-chain. The wallet address is public; the draft content is not sent to WELP servers as part of draft saving. This is browser-profile separation, not encryption: anyone with access to that browser profile and the same site origin may inspect its local storage. WELP does not store wallet private keys or seed phrases in browser storage. Wallet connection and transaction-signing prompts are controlled by the user's wallet extension or mobile wallet application.

Users can remove these browser records by clearing the site's local storage through their browser settings. Clearing local storage does not erase public blockchain records or metadata already published to IPFS. Browser storage is available to code running within the same site origin, so users should protect access to their browser profile and avoid using a shared device for private draft information.

## 6. Data sharing and user choices

WELP does not sell wallet credentials or seed phrases. Public wallet addresses, mint addresses, transaction signatures and on-chain activity are public blockchain information, not private account records. Users can disconnect their wallet using the wallet control. Disconnecting does not erase public blockchain data, public IPFS metadata already published, or local browser records.

## 7. Privacy requests and updates

A secure privacy-request contact channel must be published and verified by the service operator before account-level personal-data features are introduced. This release does not provide user accounts or an account dashboard. This policy may be updated when service providers, data flows or product capabilities change.
