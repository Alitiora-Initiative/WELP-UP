# WELP UP Terms and Risk Disclosures

**Version 3.0 · Effective 13 December 2026**

These terms describe use of the WELP UP web application (the “Service”), a non-custodial Solana launchpad and trading interface operated as a software project by Alitiora Initiative. They are product disclosures, not individualized legal, financial, tax or investment advice. Users should obtain independent advice about the laws that apply to them.

## 1. The Service

WELP provides an interface for reading public Solana blockchain data, preparing token metadata, discovering Meteora Dynamic Bonding Curve (DBC) pools, viewing trade and fee data and preparing supported transactions for a connected wallet. Stage 1 uses Meteora's already-deployed DBC program and DAMM v2. WELP does not deploy a custom Rust launch program for Stage 1.

The active application cluster is Devnet unless the source configuration is explicitly changed by the project operator. Devnet assets are test assets and have no guaranteed monetary value. A blank or unverified PoolConfig means the corresponding cluster's launch features are not ready.

## 2. Non-custodial wallet use

The Service does not ask users to provide seed phrases, private keys or wallet backups. It does not hold user wallet keys or operate a server-side signing wallet. Supported transactions are built by the Meteora SDK, simulated, presented to the connected Wallet Standard or Trust Wallet provider and signed by the user's wallet.

Users are responsible for verifying the connected account, cluster, recipient, amount, slippage, transaction instructions and network fee in the wallet prompt. Wallet approval authorizes the transaction shown by the wallet; it is not approval for future transactions. A signature, notification or redirect does not prove success until the transaction is confirmed on the selected Solana cluster.

## 3. Protocols and third-party services

The Service interacts with Solana, Meteora DBC, Meteora DAMM v2, Solana token programs, RPC providers, DEX Screener, Helius and Pinata. Those systems are independent third parties or open blockchain protocols. Their availability, fees, software, account layouts, terms and security may change. WELP does not control their operation.

## 4. Launchpad, tokens and liquidity

A token mint, metadata URI, DBC pool, successful swap, DAMM v2 migration and permanent LP lock are different states. A page will not represent metadata upload as a completed launch. A pool is shown as migrated only when its on-chain state confirms migration. Liquidity is shown as permanently locked only when DAMM v2 position data and position-NFT custody are independently decoded and verified; missing or incomplete evidence is shown as unverified.

The configured Stage 1 target includes a 35 SOL quote-reserve graduation threshold, a 0.01 SOL pool-creation fee (subject to Meteora's protocol fee split), and quote-token fee collection. Targets are not guarantees that a pool has been created or that fees or liquidity will be earned. Actual on-chain program state takes precedence over product copy.

Token creators are responsible for token identity, metadata, authorities, supply disclosures and compliance with applicable law. WELP does not guarantee a token's safety, liquidity, price, buyers, listing or market availability.

## 5. Fees and transactions

Users may pay Solana network fees, account rent, Meteora protocol fees, pool-creation fees and third-party service fees. These amounts are separate. A reusable Mainnet PoolConfig account requires account rent and a network transaction fee; the Rewards admin card calculates the current rent and transaction-fee estimate from Mainnet RPC before opening the wallet prompt.

For the Stage 1 target, the configured pool-creation fee is 0.01 SOL. Meteora's DBC fee rules allocate 90% (0.009 SOL) to the configured partner claimer and 10% (0.001 SOL) to the protocol. Creator and partner trading-fee balances are read from on-chain pool state; any claim requires the corresponding on-chain authority and an explicit wallet signature. No fee is owed merely because this document mentions a target setting.

## 6. Risks

Digital assets are volatile and may lose all value. Tokens can be malicious, frozen, illiquid or impossible to sell. Liquidity, price and fees can change rapidly. Solana transactions may fail, be delayed, incur fees, or become irreversible after confirmation. Smart contracts, wallets, RPC services, metadata providers and other software can fail or be compromised. Users may lose all assets committed to a transaction.

Security labels, risk scores, decoded account fields, audits, quote simulations and LP-lock checks have limitations. They do not guarantee safety or performance. A successful simulation does not guarantee later execution because pool state, blockhash validity, fees, liquidity and network conditions can change before confirmation.

## 7. No advice or guarantee

The Service provides software and general information, not personalized investment, legal, tax or accounting advice. WELP makes no representation that the Service will be uninterrupted, error-free, secure, suitable for any user or profitable. No guarantee is made about transaction execution, prices, liquidity, token value, market demand, rewards or recovery of funds.

## 8. Acceptable use

Users must not use the Service to defraud, manipulate markets, launder funds, evade sanctions, exploit the application, attack third-party systems, misrepresent a token or solicit wallet secrets. Users must comply with applicable laws and third-party protocol rules.

## 9. Privacy

The Service may process public wallet addresses, public Solana transaction data, basic service telemetry and metadata users choose to submit. Blockchain information is public independently of WELP. The Service does not request or store wallet private keys or seed phrases. See the Privacy Policy for more details.

## 10. Availability and changes

The Service may be changed, suspended or discontinued for security, maintenance, legal or operational reasons. A user-interface control does not itself prove that a protocol action is available. Public cluster configuration, actual on-chain state and the wallet's transaction prompt determine the relevant network and action.

## 11. Liability

To the maximum extent permitted by applicable law, the Service is provided “as is” and “as available”. WELP disclaims warranties that cannot be disclaimed only to the extent permitted by law. Nothing in these terms excludes liability that cannot lawfully be excluded or limits mandatory consumer rights.

## 12. Contact and governing law

The self-service documentation at https://welpup.fun/docs provides product information. It is not a channel for formal legal notices or privacy requests. Any dispute is subject to the laws and mandatory consumer protections applicable to the relevant parties and transaction.

---

These Terms are informational product disclosures and should be reviewed by qualified legal counsel before being treated as a final legal agreement.