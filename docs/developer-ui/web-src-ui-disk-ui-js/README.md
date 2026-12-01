# `web/src/ui/disk_ui.js`

## Purpose

Virtual-disk list, delete confirmation, and source-versus-ROM file actions.

## Detailed flow

The virtual disk is the source of truth. `refresh` rebuilds rows, asynchronously checks each file's CRC/Merkle integrity, disables execution for corrupt or unverifiable data, and exposes restoration only for corrupted catalogue ROMs with a trusted slug. A refresh generation prevents late checks from updating replaced rows. Deletion requires confirmation. `handleFileAction` reads metadata-aware content, reports integrity failures, sends `.asm`/`.chip` text to `onLoadSource`, and sends other bytes plus metadata to `onRunRom`.

## Function/component pages

- [`constructor`](./functions/constructor.md)
- [`refresh`](./functions/refresh.md)
- [`formatCorruptStatus`](./functions/formatcorruptstatus.md)
- [`handleFileAction`](./functions/handlefileaction.md)

## Dependencies and exact paths

- **File:** `web/src/ui/disk_ui.js`
- **Chapter:** [Developer interface](../README.md)
- **Direct dependencies/data:** Injected virtual-disk API and UI callbacks from `web/src/app/main.js`.

## Glossary

- **Entry point:** A module/file that starts or mounts a subsystem.
- **Adapter:** A wrapper that connects two APIs without changing their ownership.
- **State:** Data retained by an object or component between operations.
