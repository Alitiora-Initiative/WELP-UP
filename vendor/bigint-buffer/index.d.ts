/// <reference types="node" />

/** Convert a little-endian Buffer to an unsigned BigInt. */
export declare function toBigIntLE(buf: Buffer): bigint;
/** Convert a big-endian Buffer to an unsigned BigInt. */
export declare function toBigIntBE(buf: Buffer): bigint;
/** Convert an unsigned BigInt to a fixed-width little-endian Buffer. */
export declare function toBufferLE(num: bigint, width: number): Buffer;
/** Convert an unsigned BigInt to a fixed-width big-endian Buffer. */
export declare function toBufferBE(num: bigint, width: number): Buffer;
