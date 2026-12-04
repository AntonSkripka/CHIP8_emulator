# `App`

**Source:** `web/src/shop/components/App/App.jsx` · **Declaration:** `App({ bridge })`

## Essence

Loads catalogue and optional saved favorites, derives sorted/filterable game data, manages the details-dialog lifecycle, and dispatches favorite/save/run actions through the bridge.

## Contract

- **Input:** Props `{ bridge }`.
- **Output:** A React element tree for the store toolbar, genre/favorites controls, loading/error or empty state, game grid and optional selected-game dialog.
- **Side effects:** Registers/removes DOM or window listeners. Updates React state. Loads catalogue and favorites asynchronously. Changes page scroll or root overflow. May persist favorite changes through the bridge. Logs errors through the console.

## Deep explanation

`App` receives `bridge` and owns seven states: catalog, favorite slugs, selected slug, closing, error, busy and filter mode. The catalogue-loading effect runs `loadCatalog` and optional `loadFavorites` concurrently; if favorites are unsupported it starts empty, while a rejection from either request takes the shared catalog-error path. Memoized values sort games, count genres/favorites, build the favorite lookup set and filter games. In `all` mode every game is shown, `favorites` mode matches saved slugs, and other modes match a genre. The toggle callback updates local slugs optimistically, then replaces them with the bridge's persisted result when `toggleFavorite` exists. The toolbar exposes the favorite count and empty state; selected-game details receive the current favorite flag and a toggle callback. Existing effects lock scroll and listen for Escape, while save/run actions retain shared busy/error handling.

## Potential weak points

Favorite changes are optimistic and are not rolled back if persistence fails. Rapid concurrent toggles can resolve out of order because each bridge response replaces the current local list. Stored slugs not present in the loaded catalogue do not contribute to the displayed count.

## Glossary

- **DOM:** The browser's in-memory representation of HTML.
- **Callback:** A function supplied for another part of the program to invoke.
- **State:** Values retained between calls or renders.
