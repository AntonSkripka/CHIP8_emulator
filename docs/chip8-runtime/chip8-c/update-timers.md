# `update_timers`

**Function essence:** Decrements nonzero delay and sound timers by one tick.

Signature: `EMSCRIPTEN_KEEPALIVE void update_timers()`

## Input / Output / Side-effects

- **Input:** No parameters; both timers are read from the global machine state.
- **Output:** Returns no value; decrements each timer by one only while that timer is nonzero.
- **Side-effects:** Each timer is reduced by one if it is greater than zero. Batch execution uses the internal multi-tick helper to avoid repeating the export call per instruction.

## Detailed explanation

Each timer is reduced by one if it is greater than zero. The internal `update_timers_many(ticks)` path subtracts a bounded tick count from each timer, clamping at zero.

## Terminology

- **Guest memory:** The 4096-byte memory array seen by the emulated program.
- **PC:** The address of the next instruction.
- **Runtime fault:** An error value that prevents subsequent steps.

## Potential weak points

Timing frequency is controlled by the caller; this function has no clock pacing. The batch helper assumes non-negative tick counts supplied by the runtime scheduler.
