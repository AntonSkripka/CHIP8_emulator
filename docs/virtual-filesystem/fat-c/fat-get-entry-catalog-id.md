# `fat_get_entry_catalog_id`

## 1. Essence

Returns the catalogue identity stored in a directory entry.

## 2. Contract

- **Input:** Directory index.
- **Output:** Catalog ID, or zero when no usable entry exists.
- **Side effects:** None.

## 3. Under the hood

The index is resolved through the root-directory accessor; an entry must be present and pass its checksum before its catalog ID is returned.

## 4. Potential weak points

Zero can mean either an unassociated file or an invalid/missing entry; callers should not treat it as a trusted identity.

## Terms

- **Catalog ID:** Stable numeric key linking a stored game to catalogue data.
- **Directory entry:** On-disk record describing a file.
