# `timers.set_delay`

## 1. Essence

Sets the CHIP-8 delay timer.

## 2. Contract

- **Input:** Timer value as `u8`.
- **Output:** None.
- **Side effects:** Replaces the delay timer value.

## 3. Under the hood

Forwards the value to the built-in timer operation; subsequent runtime ticks decrement it toward zero.

## 4. Potential weak points

The timer is limited to 8 bits and advances independently according to runtime scheduling.

## Terms

- **Countdown:** A value reduced over time.
- **Runtime tick:** A scheduled timer step.
