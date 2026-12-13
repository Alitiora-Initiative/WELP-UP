# Third-party dependency security notes

## `bigint-buffer` (CVE-2025-3194 / GHSA-3gc7-fjrx-p6mg)

The upstream `bigint-buffer@1.1.5` release is affected by a native N-API stack-buffer overflow in its BigInt-to-Buffer conversion path. GitHub's reviewed advisory lists upstream releases through `1.1.5` as affected and currently lists no upstream fixed npm release. See the [GitHub advisory](https://github.com/advisories/GHSA-3gc7-fjrx-p6mg) and the upstream [fix proposal](https://github.com/no2chem/bigint-buffer/pull/64).

WELP replaces that transitive runtime package with the private, repository-vendored `vendor/bigint-buffer` compatibility implementation:
- It preserves the four consumed API functions: `toBigIntBE`, `toBigIntLE`, `toBufferBE` and `toBufferLE`.
- It is pure JavaScript and does not load, compile, or bundle the vulnerable native N-API addon.
- It accepts only Buffer input and non-negative BigInt values, and checks output widths before creating buffers.
- Regression tests exercise 33-byte and 257-byte non-aligned conversion cases that reproduce the upstream native stack-allocation boundary issue, plus byte-order and round-trip behaviour.

The local package is kept at version `1.1.6` so audit tools don't classify the fixed local implementation as upstream 1.1.5. This is a maintained local fork, not an upstream release; future Solana/Meteora SDK upgrades should re-evaluate whether the override can be removed.

## Solana SDK dependency chain

`@meteora-ag/dynamic-bonding-curve-sdk` and `@meteora-ag/cp-amm-sdk` currently depend on `@solana/spl-token` and the legacy `@solana/web3.js` compatibility family. The local compatibility package removes the known native `bigint-buffer` overflow path while preserving the SDK APIs. Do not upgrade to web3.js v3 or change SPL Token majors as an audit-only workaround; those majors require a separately tested SDK migration.

Other direct/transitive findings are resolved via the pinned `bn.js`, `toml` and `jayson` versions recorded in `package.json` and `package-lock.json`.
