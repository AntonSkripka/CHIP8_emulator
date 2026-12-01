# `isNumericType`

## 1. Essence

Checks whether a type name is one of the supported integer types.

## 2. Contract

- **Input:** A type name.
- **Output:** Boolean indicating whether the name exists in `NUMERIC_TYPES`.
- **Side effects:** None.

## 3. Under the hood

The function checks own-property membership in the frozen type table. The table contains signed and unsigned 4-, 8-, 16-, and 32-bit entries. **Own-property check** avoids treating inherited object keys as valid type names.

## 4. Potential weak points

This is a name-membership check only; it does not validate values or aliases. New type names must be added to the shared table.

## Terms

- **Signedness:** Whether the top bit represents a negative value.
- **Frozen:** An object that cannot be changed after creation.
