# `useMemo` — favorites set

**Source:** `web/src/shop/components/App/App.jsx` · **Declaration:** `useMemo(() => new Set(favoriteSlugs), [favoriteSlugs])`

## Essence

Builds a lookup set for checking whether a game is a favorite.

## Contract

- **Input:** The `favoriteSlugs` array.
- **Output:** A `Set` of favorite slugs.
- **Side effects:** Caches the derived set until the source array changes.

## Deep explanation

`useMemo` converts the array into a `Set`, allowing the count, filter and selected-game flag to check membership with `has`. The set is recalculated when `favoriteSlugs` changes.

## Potential weak points

The set mirrors the array exactly and does not remove unknown or duplicate identifiers itself.

## Glossary

- **Set:** A JavaScript collection that stores unique values and supports membership checks.
- **Memoization:** Reusing a calculated value while its dependencies remain unchanged.
