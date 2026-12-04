# `useState` — genre filter

**Source:** `web/src/shop/components/App/App.jsx` · **Declaration:** `useState('all')` → `[filterGenre, setFilterGenre]`

## Essence

Stores the selected filter mode: `all`, `favorites`, or a genre name.

## Contract

- **Input:** `'all'` initially; buttons may set `'favorites'` or an exact genre name. React also returns the matching setter.
- **Output:** Current value and setter; setter schedules a component render.
- **Side effects:** Registers this state slot; later calls to its setter schedule a React render.

## Deep explanation

The favorites control toggles between `favorites` and `all`; genre buttons store the exact genre label. The memoized list treats these special modes separately and compares other values against each game's normalized `genre`.

## Potential weak points

Genre values must exactly match a catalogue label; `all` and `favorites` are reserved filter modes.

## Glossary

- **Filter:** A predicate limiting which records are displayed.
- **Derived data:** A value calculated from source state rather than stored separately.
