# `vfs_read`

**Function essence:** Reads a named file into a caller buffer.

Signature: `EMSCRIPTEN_KEEPALIVE int vfs_read(const char* name, uint8_t* out_buffer, uint32_t capacity)`

## Input / Output / Side-effects

- **Input:** Filename, destination buffer, and maximum writable capacity.
- **Output:** `0` on success, `-1` for missing/empty/invalid input or insufficient capacity, `-2` for checksum or data-chain corruption.
- **Side-effects:** Verifies the directory-entry and payload CRCs, reads into temporary storage, and copies to the caller only after the data is verified.

## Detailed explanation

Rejects missing/empty files, a null buffer, insufficient capacity, invalid entry checksum, and oversized file data. It reads into a temporary buffer, checks the payload CRC, then copies only verified bytes to `out_buffer`.

## Terminology

- **Disk image:** The byte array containing all filesystem regions.
- **Cluster:** A 512-byte block used for file contents.
- **Directory entry:** Metadata containing a filename, size, and starting cluster.

## Potential weak points

Empty and missing files both fail with `-1`. CRC-32 detects accidental damage but is not cryptographic authentication.
