# `tests/disk.test.js`

## Purpose

Exercises virtual-disk integrity behavior, versioned formats, metadata and catalogue associations.

## Coverage

The suite checks ordinary reads/writes, detection of corrupted records or payloads, metadata preservation/replacement, catalogue IDs, and legacy/v2 migration outcomes. It uses the Wasm build and observable VFS exports.

## Terms

- **Regression test:** A test preventing previously fixed behavior from breaking again.
- **Migration:** Conversion from an older persisted format.
- **Integrity:** Agreement between data and its stored checksum/hash.
