# Statehood

A country-building strategy game for the browser, on phone and laptop. The full design is in [PLAN.md](PLAN.md).

**Now at stage 1, step 1: the country map.** A drawn 2D map where you choose land, name a city and choose its area. Cities grow and earn money, also while the game is closed. The 3D city comes in step 2.

## Run it

```
npm install
npm run dev
```

Open the `Local` address on this computer. On a phone on the same Wi-Fi, open one of the `Network` addresses.

- `npm test` checks the game rules
- `npm run build` makes the version to publish

## Where things are

- `src/game/` rules in plain TypeScript, with every number in `balance.ts`
- `src/map/` the drawn 2D country map
- `src/ui/` menus and buttons
- `tools/` the list of 3D models chosen for step 2
