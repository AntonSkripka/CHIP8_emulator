# `Chip8Core.runSteps`

## 1. Essence

Runs a bounded instruction batch when the Wasm module exports a batch runner.

## 2. Contract

- **Input:** `maxSteps` and optional `exitPc` (defaults to `0xFFFF`).
- **Output:** Status code, or `null` when the module lacks `_run_steps`; successful calls also update `lastRunStatus` and `lastRunSteps`.
- **Side effects:** Calls into Wasm and advances the emulator.

## 3. Under the hood

The packed Wasm result uses the high two bits for status and the lower 30 for the executed count. The wrapper masks and stores both fields, returning the status.

## 4. Potential weak points

Callers must handle `null` and read `lastRunSteps` for instruction count; the count is not the method's return value.

## Terms

- **Status code:** Numeric outcome category.
- **Bit mask:** Operation selecting a subset of bits.
