# `get_sound_timer`

## 1. Essence

Reads the current sound-timer value.

## 2. Contract

- **Input:** None.
- **Output:** 8-bit timer value.
- **Side effects:** None.

## 3. Under the hood

Returns the sound timer from the shared CHIP-8 instance for the browser audio bridge.

## 4. Potential weak points

The value changes as the 60 Hz timer advances and should not be treated as wall-clock time.

## Terms

- **Sound timer:** CHIP-8 countdown controlling sound duration.
- **Tick:** One timer update interval.
