# `Chip8Emulator`

**Source:** `web/src/core/chip8_emulator.js`

## Purpose

Coordinates the WebAssembly core, display, monitor, memory map, and scheduler to load and run CHIP-8 or compiled CHIP Language programs.

## Operation

Construction stores the injected collaborators and callbacks, chooses a default instruction rate, loads the built-in Pong ROM, and refreshes the stack UI. `start` schedules recurring frames. When supported, each frame submits a bounded batch to Wasm; execution stops on a runtime fault or compiled-program exit PC, and timer advancement is applied in bulk. Older modules use the single-step fallback. Loading methods configure the core and transfer ROM bytes or validated assembled segments. `runAsm` defaults to `chip8-dev` so IDE assembly can use extension instructions; pass `{ profile: 'chip8' }` for base CHIP-8. Ordinary ROM loading remains separate. Language compilation uses the optional module resolver and associates generated code with source locations.

## Methods

See the individual method pages in this directory, including private-by-convention `findSourceLocation`.

The batch-execution compatibility path is documented at [`runStepsWithFallback`](./runStepsWithFallback.md).

## Terms

- **Core:** the WebAssembly-backed CHIP-8 machine.
- **ROM:** a byte sequence loaded as a program.
- **Tick rate:** the configured number of CHIP-8 instruction cycles per display frame, as used in the scheduling interval.
- **Source map:** compiler metadata that associates generated addresses with original source positions.
