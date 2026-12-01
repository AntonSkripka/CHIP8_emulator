# Tests

## Purpose

Node.js test suites for assembly, CHIP Language compilation, emulator integration/runtime behavior, and source-file storage flows.

## Data and control flow

`npm test` builds WebAssembly and runs the assembler, compiler, disk, emulator-runtime, memory-map and source-files suites using Node's built-in test runner. `npm run test:runtime` builds WebAssembly and executes runtime and disk suites. Compiler tests cover typed numeric values, casts, pointers, UTF-8 strings and bundled standard-library imports; disk/runtime tests cover FAT v3 checksums, metadata, migration, batch execution, and runtime faults.

## Covered files

- [tests/assembler.test.js](./assembler-test-js/README.md) — Assembly encoding, validation, labels, segments and profile behavior.
- [tests/compiler.test.js](./compiler-test-js/README.md) — Compiler syntax, types, modules, static data, code generation and VFS lowering.
- [tests/emulator-runtime.test.js](./emulator-runtime-test-js/README.md) — Integration of compiler output/source maps/runtime faults with emulator orchestration.
- [tests/runtime.test.js](./runtime-test-js/README.md) — Execution semantics, memory safety, stacks, modules and VFS syscall behavior.
- [tests/source-files.test.js](./source-files-test-js/README.md) — Saving and loading CHIP Language source files via virtual-disk UI callbacks.
- [tests/disk.test.js](./disk-test-js/README.md) — Disk integrity, metadata, catalogue IDs and migrations.
- [tests/memory-map.test.js](./memory-map-test-js/README.md) — Memory-map partial redraw behavior and cached snapshots.

## Glossary

- **Assertion:** A condition that must hold or the test fails.
- **Harness:** A controlled test environment that substitutes dependencies.
- **Source map:** Metadata mapping generated instructions back to source locations.
