# `restoreGame`

## 1. Essence

Replaces a damaged disk ROM with the verified game-store copy.

## 2. Contract

- **Input:** Existing disk filename and catalogue slug.
- **Output:** Promise resolving to the filename after successful restoration.
- **Side effects:** Loads catalogue metadata and a verified ROM, writes the ROM and game metadata to the disk, and refreshes the disk UI; rejects for unsupported/untrusted games or storage failure.

## 3. Under the hood

The method confirms the catalogue record is CHIP-8-compatible and has a bundled integrity-manifest entry. `fetchRom` then verifies its bytes; only after that does `writeFile` replace the named disk entry and trigger a refresh.

## 4. Potential weak points

The catalogue metadata and bundled integrity manifest must remain synchronized. A failed disk write rejects and does not report successful restoration.

## Terms

- **Restoration:** Replacing damaged data with a verified copy.
- **Manifest:** Trusted expected hashes for catalogue assets.
- **Promise rejection:** An asynchronous operation's failure result.
