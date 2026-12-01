# `verifyRomMerkle`

## 1. Essence

Checks a ROM's size, chunk hashes, and Merkle root against its catalogue manifest entry.

## 2. Contract

- **Input:** ROM `Uint8Array`, manifest game record (`size`, `leaves`, `root`), and optional Web Crypto API.
- **Output:** `{ valid, corruptedChunks }`, where chunk indexes identify mismatches.
- **Side effects:** Uses asynchronous SHA-256 digest operations; throws if Web Crypto SHA-256 is unavailable.

## 3. Under the hood

The ROM is split into 512-byte chunks. Each leaf digest includes a domain-separation byte, the big-endian chunk index, and chunk bytes. Parent nodes hash a different prefix followed by left/right digests; an odd final node is paired with itself. Validity requires matching size, leaf count, every leaf hash, and the final root. The root is a catalogue integrity reference, not a signature proving who authored the catalogue.

## 4. Potential weak points

Verification depends on the manifest being trusted and Web Crypto being available. It detects mismatch but cannot repair bytes; restoration must load a separately trusted catalogue source. Empty ROMs produce no leaf and therefore cannot satisfy a normal root record.

## Terms

- **Domain separation:** Prefixing different hash inputs so leaf and parent hashes cannot be confused.
- **Manifest:** A structured set of expected integrity values.
- **Digest:** Fixed-size output of a hash function.
