# `MediaCounter`

## 1. Essence

Presents the active preview number and total count.

## 2. Contract

- **Input:** Text content, normally rendered as `FRAME NN / NN`.
- **Output:** Styled span.
- **Side effects:** None.

## 3. Under the hood

Uses compact typography and prevents line wrapping; the parent marks the counter as a live region.

## 4. Potential weak points

The component does not calculate the count or announce changes without the parent's accessibility attributes.

## Terms

- **Live region:** Accessibility feature announcing dynamic text changes.
- **Counter:** Display of current and total items.
