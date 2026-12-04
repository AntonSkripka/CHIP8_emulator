# `useMemo-filtered-games`

**Source:** `web/src/shop/components/App/App.jsx` · **Declaration:** `useMemo(() => filterByGenreOrFavorites(games, filterGenre, favoritesSet), [games, filterGenre, favoritesSet])`

## Essence

Returns all games, only favorites, or games matching the selected genre.

## Contract

- **Input:** `games`, selected `filterGenre`, and `favoritesSet`.
- **Output:** All records for `all`, favorite records for `favorites`, or records with an exact matching genre.
- **Side effects:** Caches a derived value for the listed dependencies; its calculation does not mutate application state.

## Deep explanation

The `all` branch returns the original games array. The `favorites` branch tests each game's slug against the memoized `Set`; all other values use strict equality between `game.genre` and `filterGenre`.

## Potential weak points

Genre filtering uses strict equality and does not normalize case/whitespace. Favorite filtering excludes saved slugs not present in the currently loaded catalogue.

## Glossary

- **DOM:** The browser's in-memory representation of HTML.
- **Callback:** A function supplied for another part of the program to invoke.
- **State:** Values retained between calls or renders.
