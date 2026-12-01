# `web/src/storage/rom_integrity.js`

## Responsibility

Verifies catalogue ROM bytes against a bundled SHA-256 Merkle manifest and reports which fixed-size chunks differ.

## Functions

- [`verifyRomMerkle`](./verifyrommerkle.md)
- [`toHex`](./tohex.md)
- [`digest`](./digest.md)

## Terms

- **SHA-256:** A cryptographic hash function producing a 256-bit digest.
- **Merkle tree:** A tree of hashes used to summarize and verify chunks of data.
- **Leaf:** A hash representing one data chunk at the base of a Merkle tree.
