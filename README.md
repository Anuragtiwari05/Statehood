# Statehood

A country-building strategy game for the browser, on phone and laptop. The full design is in [PLAN.md](PLAN.md).

**Now at stage 1, step 4: railways between cities.** On the drawn map you choose land, name a city and press **Enter**. Inside, roads, houses, offices, towers, parks and traffic grow by themselves with the population. You can look around, change the time of day, and buy more land when a city is full.

Press **Build** in a city to place a railway line, station, airport, port or bridge, and in the capital also parliament, central bank and five other government buildings. The preview is green where it may stand and red where it may not. Tap a finished building to see what it does or to remove it.

Two cities that both have a station can be joined by rail. Tap a city on the map, press **Join by rail** and choose the other city, or drag from one city to the other to draw the line yourself. The card shows the price, the passengers and the money per day. Trains arrive, stop and leave inside the cities. On the map a railway is only a line.

Every city has a **score** from 0 to 100. People move to better places, so a good city grows and a bad one shrinks. Tap a city to see its score, how fast it grows and its two biggest problems. Press **Services** to build power, water, hospital, school, police, cleaning and a factory, and to make them bigger when the city grows. Drought, heat and heavy rain come with a warning 10 days before.

To see 20 years with five cities in numbers: set `SHOW=1` and run `npx vitest run src/game/growth.test.ts`.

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
