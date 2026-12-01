# `pointerPointeeType`

## 1. Essence

Returns the numeric type referenced by a pointer type.

## 2. Contract

- **Input:** Candidate pointer type.
- **Output:** Pointee type name, or `null` for a non-pointer type.
- **Side effects:** None.

## 3. Under the hood

The helper first validates the full pointer type, then removes the leading `*`; this avoids treating malformed pointer strings as valid.

## 4. Potential weak points

The result must be checked for `null` before use.

## Terms

- **Pointee:** The type of a value addressed by a pointer.
- **Validation:** Checking that input meets a defined rule.
