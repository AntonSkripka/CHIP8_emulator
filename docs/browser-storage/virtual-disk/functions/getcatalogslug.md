# `VirtualDisk.getCatalogSlug`

## 1. Essence

Resolves a positive catalogue ID to its slug in the bundled manifest.

## 2. Contract

- **Input:** Numeric catalogue ID.
- **Output:** Matching slug or `null`.
- **Side effects:** None.

## 3. Under the hood

Rejects non-positive or non-integer IDs, then searches manifest games for a matching stable ID.

## 4. Potential weak points

Manifest updates must preserve IDs for existing disk entries; an unknown ID cannot establish a trusted source.

## Terms

- **Slug:** Stable string key identifying a catalogue game.
- **Manifest:** Bundled expected integrity data.
