# `timers.wait`

## 1. Essence

Waits for a delay timer to reach zero.

## 2. Contract

- **Input:** Number of timer ticks as `u8`.
- **Output:** None.
- **Side effects:** Sets the delay timer and keeps the guest program in a loop until it expires.

## 3. Under the hood

Sets the timer, repeatedly reads it, and exits when the value becomes zero; timer progress is provided by runtime scheduling.

## 4. Potential weak points

This is a busy wait in guest instruction space and has no timeout/cancellation path beyond the timer itself.

## Terms

- **Busy wait:** Repeated checking while consuming execution steps.
- **Timer expiration:** Reaching zero after scheduled decrements.
