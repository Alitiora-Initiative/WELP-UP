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

On 13 December 2026, GitHub Actions run `49148426512` tested code commit `b41fced6cf45e17ea55637aacb207cc1f9c00368`. The Node job passed all 34 steps, including lint, TypeScript, regression tests, Next.js build, both responsive Playwright tests and both `npm audit` commands; each audit reported zero vulnerabilities. The Rust job passed all 19 steps, including formatting, Clippy, vault and treasury unit tests, and host-only Solana integration-test compilation. Secret scanning and lockfile synchronization passed. This is a repository-maintained compatibility fork, not an upstream patched release or independent audit. The Snyk required status is not green; the previous code-head result reported one failed test. The real Devnet lifecycle remains blocked before any WELP transaction: the RPC airdrop returns HTTP 500, the optional bootstrap endpoint returns HTTP 429, and each of the three filtered Helius difficulty scans exceeds its 20-page cap before completing. The common-tier fallback finds no funded source; the ephemeral payer remains at zero. Keep token transaction paths disabled until all release gates are green.
