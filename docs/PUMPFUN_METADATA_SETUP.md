# Legacy Pump.fun metadata storage

**Scope:** this document applies only to the separate legacy PumpPortal/Pump.fun launch route. It does not describe Meteora Dynamic Bonding Curve metadata or DAMM v2.

The legacy PumpPortal flow pins creator image metadata to public IPFS through the server-side Pinata integration. The browser supplies token fields and a public image URL; the server validates URL and image retrieval rules, screens outbound links, pins image/JSON and prepares the PumpPortal transaction. The connected wallet remains the signer.

## Production configuration

- PINATA_JWT: server-side Sensitive variable in Vercel. Never use a NEXT_PUBLIC_ prefix.
- WEBACY_API_KEY: server-side credential used for configured outbound-link screening.

## Boundary

PumpPortal's create transaction targets the public Pump.fun curve. It is not a Meteora DBC pool, does not use the DBC partner PoolConfig and does not control DAMM v2 migration or LP locking. Keep its provider-specific validation and fee assumptions separate from the manual Jupiter swap path.
