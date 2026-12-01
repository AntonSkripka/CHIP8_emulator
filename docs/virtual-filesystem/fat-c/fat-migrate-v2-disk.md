# `fat_migrate_v2_disk`

## 1. Essence

Validates a version-2 disk and upgrades its integrity fields to format version 3.

## 2. Contract

- **Input:** Initialized FAT state whose boot sector identifies format v2.
- **Output:** `1` on success, `0` when the image is not v2, and `-1` on validation/allocation failure.
- **Side effects:** Adds catalog/data/metadata checksums and updates boot-sector version; restores the backup on validation failure.

## 3. Under the hood

The migration backs up the image, checks filenames and duplicate entries, validates file and metadata cluster chains without allowing shared clusters, recomputes CRCs, then advances the format version.

## 4. Potential weak points

Invalid chains or shared clusters cause migration failure. The backup must remain available until conversion completes to guarantee rollback.

## Terms

- **Versioned format:** A disk layout identified by a version field.
- **Rollback:** Restoring the previous state after a failed operation.
- **Cluster chain:** Linked blocks representing a file.
