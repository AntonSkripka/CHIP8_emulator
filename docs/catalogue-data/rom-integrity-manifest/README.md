# `web/src/storage/rom_integrity_manifest.json`

## Purpose

Generated catalogue integrity data: algorithm/version metadata, fixed chunk size, and per-slug ROM size, leaf hashes, and Merkle root.

## Generation and use

`npm run integrity:generate` regenerates the manifest from catalogue ROMs; `npm run integrity:check` and the `dev:server`/`build:site` scripts fail when checked-in data is stale. At runtime, `verifyRomMerkle` validates downloaded catalogue bytes before the store saves or runs them. The file is an integrity reference, not a cryptographic signature; trust depends on the application bundle and its distribution.

## Terms

- **Merkle root:** Final hash summarizing all ROM chunks.
- **Leaf hash:** Hash for one indexed chunk.
- **Generated file:** Data that should be recreated by its source tool rather than edited by hand.
