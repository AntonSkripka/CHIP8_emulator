# `saveGame`

**Source:** `web/src/shop/services/emulator_bridge.js` · **Declaration:** `saveGame(slug, metadata = null)`

## Essence

Fetches and verifies a ROM, finds a disk filename, stores it with catalogue metadata, refreshes the disk list and returns the chosen filename.

## Contract

- **Input:** Catalogue slug and optional metadata object.
- **Output:** A Promise resolving to the generated disk filename; fetch/write failures reject it.
- **Side effects:** Changes disk, emulator or theme state. Performs asynchronous fetch/data loading.

## Deep explanation

`fetchRom` validates the ROM against its integrity manifest. The method then generates a collision-free filename and writes both the bytes and JSON metadata, ensuring the slug is included. A failed disk write rejects instead of refreshing the listing.

## Potential weak points

Disk metadata is JSON-serialized by the virtual-disk layer; non-serializable metadata causes the write to fail.

## Glossary

- **DOM:** The browser's in-memory representation of HTML.
- **Callback:** A function supplied for another part of the program to invoke.
- **State:** Values retained between calls or renders.
