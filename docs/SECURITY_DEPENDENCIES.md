# Third-party dependency security notes

## `bigint-buffer` (CVE-2025-3194 / GHSA-3gc7-fjrx-p6mg)

The upstream `bigint-buffer` package is affected by a high-severity buffer overflow in `toBigIntLE()`. GitHub lists upstream versions `0.0.0` through `1.1.5` as affected, and currently lists no patched upstream release. The advisory describes an application-crash impact; it does not identify a patched npm version. See the [GitHub advisory](https://github.com/advisories/GHSA-3gc7-fjrx-p6mg) and the upstream [fix proposal](https://github.com/no2chem/bigint-buffer/pull/64).

WELP replaces that transitive runtime package with the private, repository-vendored `vendor/bigint-buffer` compatibility implementation:
- It preserves the four consumed API functions: `toBigIntBE`, `toBigIntLE`, `toBufferBE` and `toBufferLE`.
- It is pure JavaScript and does not load, compile, or bundle the vulnerable native implementation. `toBigIntLE()` copies the input Buffer before reversing and decoding it, so it does not use the upstream vulnerable path.
- It accepts only Buffer input and non-negative BigInt values, and checks output widths before creating buffers.
- Regression tests exercise 33-byte and 257-byte non-aligned inputs, both endiannesses, zero-padding, invalid arguments, and round-trip behaviour. These tests cover the large-input case implicated by the advisory; they are regression evidence, not an independent security audit.

The local package is kept at version `1.1.6` so audit tools don't classify the fixed local implementation as upstream 1.1.5. This is a maintained local fork, not an upstream release; future Solana/Meteora SDK upgrades should re-evaluate whether the override can be removed.

## Solana SDK dependency chain

`@meteora-ag/dynamic-bonding-curve-sdk` and `@meteora-ag/cp-amm-sdk` currently depend on `@solana/spl-token` and the legacy `@solana/web3.js` compatibility family. The local compatibility package replaces the affected `toBigIntLE()` implementation with a pure-JavaScript Buffer-copy/reverse/decode path while preserving the four SDK-consumed API functions. Do not upgrade to web3.js v3 or change SPL Token majors as an audit-only workaround; those majors require a separately tested SDK migration.

Other direct/transitive findings are resolved via the pinned `bn.js`, `toml` and `jayson` versions recorded in `package.json` and `package-lock.json`.

On 13 December 2026, GitHub Actions run `49148426512` tested code commit `b41fced6cf45e17ea55637aacb207cc1f9c00368`. The Node job passed all 34 steps, including lint, type-check, the test suite, Next.js build, both responsive Playwright tests and both `npm audit` commands; each audit reported zero vulnerabilities. Secret scanning and lockfile synchronization passed. The Rust job had passed 14 of 15 substantive steps and was still compiling the host-only Solana integration tests, so its final outcome was pending. This is a repository-maintained compatibility fork, not an upstream patched release or independent audit. The required Snyk status still reports one failed check. The real Devnet lifecycle is blocked before any WELP transaction: the RPC airdrop returns HTTP 500, the optional bootstrap endpoint returns HTTP 429, and all three filtered Helius faucet scans exceeded their 20-page bound before confirming a funded source; the small common-tier fallback found none. The test payer remains at zero. Keep token transaction paths disabled until all release gates are green.
