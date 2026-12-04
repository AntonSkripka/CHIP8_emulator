# `useState` — favorite slugs

**Source:** `web/src/shop/components/App/App.jsx` · **Declaration:** `useState([])` → `[favoriteSlugs, setFavoriteSlugs]`

## Essence

Stores game slugs marked as favorites.

## Contract

- **Input:** An initially empty array; catalogue loading replaces it with the bridge's saved list when available.
- **Output:** Current favorite slugs and a setter that schedules a React render.
- **Side effects:** Registers a React state slot; updates trigger rerendering of favorite controls, filtering and the selected-game details.

## Deep explanation

The state is an array of catalogue slugs. The loading effect initializes it from `bridge.loadFavorites()` or an empty list when that method is unavailable. `handleToggleFavorite` applies an immediate local change and may later replace the array with the result returned by `bridge.toggleFavorite`.

## Potential weak points

The list is not validated against the loaded catalogue in this component. Unknown slugs remain in state but are excluded from the visible count and game list.

## Glossary

- **Slug:** Stable text identifier for a catalogue game.
- **Rerender:** React's process of recalculating a component's output after state changes.
