# `string.equals`

## 1. Essence

Compares two strings byte by byte.

## 2. Contract

- **Input:** Two strings.
- **Output:** `bool`.
- **Side effects:** Reads both strings.

## 3. Under the hood

It first compares byte lengths, then scans corresponding indexes until a mismatch or the end.

## 4. Potential weak points

Comparison is bytewise, not locale-aware or Unicode-normalizing.

## Terms

- **Bytewise comparison:** Comparing encoded bytes in sequence.
- **Unicode normalization:** Converting equivalent text forms to a common representation.
