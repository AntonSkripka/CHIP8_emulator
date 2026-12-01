# `drawCell`

## 1. Essence

Draws one memory cell and its current instruction/register markers.

## 2. Contract

- **Input:** Address, byte value, PC, I register, and cell size.
- **Output:** None.
- **Side effects:** Draws the cell to the canvas and updates marker tracking.

## 3. Under the hood

Calculates row/column from the address, chooses a value color, paints the cell, and delegates marker rendering.

## 4. Potential weak points

Address must be within the 4096-byte memory view.

## Terms

- **Cell:** One visual representation of a memory byte.
- **Marker:** Overlay indicating a relevant address.
