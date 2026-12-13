# WELP safe bigint-buffer compatibility package

This is a small, local, pure-JavaScript compatibility implementation of the
four public conversion functions exported by upstream `bigint-buffer` 1.1.5.
It intentionally does not load or compile the upstream native N-API addon.

The upstream native `fromBigInt` implementation has a stack-buffer bounds
error when converting a small BigInt into a large, non-64-byte-aligned output
buffer. WELP's replacement uses Node's bounds-checked Buffer APIs and validates
unsigned BigInt values and widths before conversion. Regression tests cover
the upstream 33-byte and 257-byte non-aligned cases.

API: `toBigIntBE`, `toBigIntLE`, `toBufferBE`, `toBufferLE`.

The original project is licensed under Apache-2.0:
https://github.com/no2chem/bigint-buffer

This local package is private to WELP-UP and is not published to npm. Its
version is bumped to 1.1.6 so npm's audit metadata does not misidentify the
patched implementation as the vulnerable upstream 1.1.5 release.
