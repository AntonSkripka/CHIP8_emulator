# `fetchRom`

**Source:** `web/src/shop/services/emulator_bridge.js` · **Declaration:** `fetchRom(slug)`

## Essence

Fetches the slug's `.ch8` URL, rejects HTTP failures, and returns bytes only after trusted Merkle-manifest verification.

## Contract

- **Input:** `slug` from the source declaration.
- **Output:** A Promise resolving to a verified ROM `Uint8Array`; rejects for HTTP failure, missing manifest record, or integrity mismatch.
- **Side effects:** Performs asynchronous fetch/data loading.

## Deep explanation

Fetches the URL-encoded slug path, converts the response to bytes, retrieves the slug's manifest entry, and calls `verifyRomMerkle`. It throws rather than returning bytes when no trusted entry exists or the SHA-256 Merkle check fails.

## Potential weak points

Integrity depends on the bundled manifest being current and trusted; the check does not validate game behavior or runtime compatibility.

## Glossary

- **DOM:** The browser's in-memory representation of HTML.
- **Callback:** A function supplied for another part of the program to invoke.
- **State:** Values retained between calls or renders.
