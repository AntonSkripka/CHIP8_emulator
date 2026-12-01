# `vfs_read_metadata`

## 1. Essence

Reads a file's metadata after validating its directory entry and metadata CRC.

## 2. Contract

- **Input:** Filename, output buffer, and buffer capacity.
- **Output:** `0` on success, `-1` for missing/invalid data or insufficient capacity, `-2` for checksum/read corruption.
- **Side effects:** Copies verified metadata into the caller's buffer; leaves it unchanged on failed verification.

## 3. Under the hood

Metadata is read into a temporary buffer, checked against the stored CRC-32, and copied to the output only after verification succeeds.

## 4. Potential weak points

The caller must query size or provide enough capacity. CRC-32 catches accidental damage but does not authenticate metadata.

## Terms

- **Temporary buffer:** Short-lived memory used before exposing data to a caller.
- **CRC-32:** Error-detection checksum.
