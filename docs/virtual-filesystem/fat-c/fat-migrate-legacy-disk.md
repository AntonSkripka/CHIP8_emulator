# `fat_migrate_legacy_disk`

## 1. Essence

Validates and converts an older legacy disk image to FAT format version 3.

## 2. Contract

- **Input:** Current disk-memory image in the legacy layout.
- **Output:** `1` when migrated, `0` when the image is not legacy, and `-1` on invalid data or allocation failure.
- **Side effects:** Rebuilds the disk image and file chains; on migration failure after formatting, restores the original image.

## 3. Under the hood

The function snapshots the image, validates filenames, duplicate names, sizes, and cluster ownership, stages file payloads, then formats v3 and rewrites each file with a data CRC and entry checksum.

## 4. Potential weak points

Migration rejects malformed or overlapping chains. Temporary allocations require memory proportional to the one-megabyte disk image; callers must preserve the image when the function reports failure.

## Terms

- **Legacy layout:** An older on-disk organization.
- **Staging:** Temporarily holding validated data before replacing its source.
- **Cluster ownership:** Ensuring a cluster belongs to only one stored chain.
