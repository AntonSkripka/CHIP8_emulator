# `vfs_init`

**Function essence:** Validates the disk format, migrates supported older images, and formats only a blank image.

Signature: `EMSCRIPTEN_KEEPALIVE int vfs_init()`

## Input / Output / Side-effects

- **Input:** No parameters; reads and may reformat the shared disk image.
- **Output:** `0` for current v3, `1` for successful migration, `2` for a blank image formatted as v3, `-1` for unsupported/corrupt data or migration failure.
- **Side-effects:** Maps disk pointers, validates version/layout, performs migration when supported, and recounts free clusters for valid v3 images.

## Detailed explanation

Recognizes current v3, migrates v2 or legacy images, and formats only an all-zero disk. Nonblank unknown/damaged images are rejected to avoid destroying data.

## Terminology

- **Disk image:** The byte array containing all filesystem regions.
- **Cluster:** A 512-byte block used for file contents.
- **Directory entry:** Metadata containing a filename, size, and starting cluster.

## Potential weak points

Migration validates file names, duplicate entries and cluster chains; ordinary v3 initialization recounts free clusters but does not eagerly checksum every file payload.
