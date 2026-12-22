# Statehood

A country-building strategy game for the browser, on phone and laptop. The full design is in [PLAN.md](PLAN.md).

**Now at stage 1, step 3: building inside the city.** On the drawn map you choose land, name a city and press **Enter**. Inside, roads, houses, offices, towers, parks and traffic grow by themselves with the population. You can look around, change the time of day, and buy more land when a city is full.

Press **Build** in a city to place a railway line, station, airport, port or bridge, and in the capital also parliament, central bank and five other government buildings. The preview is green where it may stand and red where it may not. Tap a finished building to see what it does or to remove it. Joining two cities by rail, with moving trains, comes in step 4.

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
- `src/world/` the 3D city, loaded only after Enter and cleared when you leave
- `public/` 3D models, ground pictures and skies, listed in [CREDITS.md](CREDITS.md)
- `tools/` scripts that make those files small, the list of chosen models, and `make-thumbs.mjs` for the pictures in the build menu
