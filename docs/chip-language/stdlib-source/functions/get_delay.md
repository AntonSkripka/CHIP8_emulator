# `timers.get_delay`

## 1. Essence

Reads the CHIP-8 delay timer.

## 2. Contract

- **Input:** None.
- **Output:** Current timer value as `u8`.
- **Side effects:** Reads timer state.

## 3. Under the hood

Forwards to the compiler built-in `timers.get_delay`.

## 4. Potential weak points

The value is updated by the runtime at 60 Hz and is not a wall-clock duration.

## Terms

- **Delay timer:** CHIP-8 countdown value.
- **Tick:** One timer update.
