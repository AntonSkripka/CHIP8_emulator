# `VirtualDisk.verifyFileIntegrity`

## 1. Essence

Classifies a disk file as valid, corrupt, or not verifiable from the catalogue manifest.

## 2. Contract

- **Input:** Filename and optional catalogue ID.
- **Output:** Promise resolving to status plus optional slug and corrupted chunk indexes.
- **Side effects:** Reads the file and performs SHA-256 Merkle checks for catalogue ROMs; rethrows unexpected errors.

## 3. Under the hood

It reads payload and metadata, maps a numeric catalog ID to a slug or uses metadata slug, and checks ROM bytes against the bundled manifest. CRC failures yield `corrupt`; files without a manifest entry are `unverified`; a verified match is `valid`.

## 4. Potential weak points

Only ROMs with a trusted catalogue manifest can be authenticated against known bytes; ordinary local files remain unverified by Merkle data.

## Terms

- **Status:** Classification returned by an operation.
- **Unverified:** No trusted reference exists for comparison.
- **Merkle check:** Verification using indexed chunk hashes and a root hash.
