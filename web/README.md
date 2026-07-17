# Web app

The user-facing map is a static Vite + React application. It fetches precomputed
travel-time files in the browser; there is no application backend.

## Development

```sh
npm install
npm run dev
npm run lint
npm run test
npm run build
```

The app reads `meta.json` and origin files from `/data` by default. Set
`VITE_DATA_BASE_URL` to use a published dataset instead:

```sh
VITE_DATA_BASE_URL=https://example.com/v1 npm run dev
```

For local data, place the generated dataset under `public/data/`. See the root
[README](../README.md#development) for the generation command.

## Code structure

- `src/App.tsx` is the composition root. It connects the reducer, workflow hooks,
  and visible components without owning their implementation details.
- `src/lib/` contains framework-free state transitions, geometry, URL handling,
  dataset decoding, and external-service clients. `appState.ts` is the reducer;
  `starts.ts` is the shared start model; `timeSelection.ts` owns interval grids,
  90/150-minute scale invariants, boundary predicates, and the canonical destination
  mask and matching-cell count.
- `src/hooks/` owns React effects and async workflows: bootstrap, start selection,
  search, derived travel geometry, URL synchronization, and the mobile sheet's
  pointer interaction. `useAnimatedTravelTimeSelection.ts` owns the retargetable
  boundary animation independently from `useTravelGeometry.ts`.
- `src/components/` renders state and turns user interaction into callbacks.
  `MapView` is the imperative adapter around MapLibre. `AdvancedOptions` composes
  `AdvancedOptionsContainer` (responsive sheet/drawer behavior) with
  `AdvancedOptionsControls` (the settings form).

The main flow is:

1. `useAppBootstrap` loads metadata and restores starts from the URL.
2. `useStartActions` snaps a map, search, or geolocation selection to the grid and
   loads its travel-time field.
3. `appReducer` applies start, status, time, interval, scale, selection-mode, and
   view transitions.
4. `useTravelGeometry` derives the Within/Between boundary and optional valid-cell
   area percentage from every loaded field, or the unchanged slowest-time heatmap
   from their byte-wise maximum.
5. `App` passes that state to `MapView` and the controls; `useUrlSync` keeps the
   share link current.

## Tests

Vitest covers both framework-free logic and React behavior. Component tests use
Testing Library with jsdom. Tests construct small in-memory grids and mock network or
browser boundaries, so they do not require a downloaded travel-time dataset. Tests
live beside the source they cover.
