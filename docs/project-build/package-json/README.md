# `package.json`

## Purpose

npm scripts and the React, Emotion, Vite and React-plugin dependency declarations.

## Detailed flow

The npm-facing `dev`, `build`, and `deploy` scripts delegate to root Make targets. `dev:server` and `build:site` check that the bundled ROM integrity manifest matches the catalogue data. `test` builds WASM and runs focused assembler/compiler/disk/runtime/memory-map/source-file suites; `test:runtime` runs runtime and disk suites. `migrate:disk` builds WASM and converts a legacy disk image; `integrity:generate` regenerates the catalogue ROM Merkle manifest and `integrity:check` validates it; `bench:runtime` builds WASM before measuring runtime throughput. `preview` serves the built output. Runtime dependencies are React 19 and Emotion; Vite 6 and the React plugin are development dependencies.

## Function/component pages

- No functions are defined in this file.

## Dependencies and exact paths

- **File:** `package.json`
- **Chapter:** [Project build and delivery](../README.md)
- **Direct dependencies/data:** Node/npm; build commands delegate to the root `Makefile`; React/Emotion/Vite packages.

## Glossary

- **Entry point:** A module/file that starts or mounts a subsystem.
- **Adapter:** A wrapper that connects two APIs without changing their ownership.
- **State:** Data retained by an object or component between operations.
