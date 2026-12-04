# `useMemo` — favorites count

**Source:** `web/src/shop/components/App/App.jsx` · **Declaration:** `useMemo(() => games.filter(...).length, [games, favoritesSet])`

## Essence

Counts favorite games that exist in the loaded catalogue.

## Contract

- **Input:** The current `games` array and `favoritesSet`.
- **Output:** Number of catalogue games whose slugs are favorites.
- **Side effects:** Caches the calculated number until either dependency changes.

## Deep explanation

The calculation filters catalogue games by set membership and returns the matching array length. Saved identifiers not present in the catalogue are intentionally not counted.

## Potential weak points

The displayed count is based on loaded catalogue entries, not the total number of stored favorite slugs.

## Glossary

- **Catalogue:** The list of games currently available to the store.
- **Dependency:** A value whose change causes a memoized calculation to run again.
