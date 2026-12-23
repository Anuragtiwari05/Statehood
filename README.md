# Statehood

A country-building strategy game for the browser, on phone and laptop. The full design is in [PLAN.md](PLAN.md).

**Now done: map, cities, railways, buildings, government, people's demands, elections, neighbours and war (sections 1 to 11 of the plan).** On the drawn map you choose land, name a city and press **Enter**. Inside, roads, houses, offices, towers, parks and traffic grow by themselves with the population. You can look around, change the time of day, and buy more land when a city is full.

Press **Build** in a city to place a power station, waterworks, hospital, school, army base, railway line, station, airport, port or bridge, and in the capital also parliament, central bank and five other government buildings. The preview is green where it may stand and red where it may not. Tap a finished building to see what it does or to remove it.

No two bridges look the same. Choose a type that suits the length, pick one of three new designs, and give the bridge its name.

Two cities that both have a station can be joined by rail. Tap a city on the map, press **Join by rail** and choose the other city, or drag from one city to the other to draw the line yourself. The card shows the price, the passengers and the money per day. Trains arrive, stop and leave inside the cities. On the map a railway is only a line. A river stops the tracks until you build a **railway bridge**.

Tap a railway station and press **Enter** to walk through it: ticket hall, platforms, shops, waiting hall, and trains that keep to the timing board. Press **Trains** to choose where trains go, which way and how often. The **eye** button hides every menu so that you only see the picture.

Every city has a **score** from 0 to 100. People move to better places, so a good city grows and a bad one shrinks. Tap a city to see its score, how fast it grows and its two biggest problems. Press **Services** to build power, water, hospital, school, police, cleaning and a factory, and to make them bigger when the city grows. Drought, heat and heavy rain come with a warning 10 days before.

Green lines on the map show people who move to a city, red lines show people who leave one. The button with the small arrow hides them. In a city, tap the ground to see that part of the city: its score, why it is good or bad, and how many houses are being built or stand empty.

Stations and airports have four levels. Tap one in a city and press **Upgrade** to see before and after, the price and the building time.

Tap empty land on the map to build a **farm**, or a marked place to dig for coal, iron or oil. Buildings wear out and need **repairs**.

The **Government** button at the top opens the letters from your people and the seven government buildings: vote on bills in Parliament, set the interest rate, the tax and the yearly budget, and read the history book. **Chief ministers** shows your states: who rules them, if they support you, and what you can do for them. Each building has a real 3D room inside: press **Look around**.

Every four years there is an **election**. Give speeches, make promises, and keep them. In the PM's office you name your country and choose how you govern.

The **World** button opens your four neighbours: call them, visit them, trade, borrow, and answer what they do. General Varko can build a dam on the river that waters your farms. If it comes to **war**, tap one of your armies on the map and then a target.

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
- `src/world/` the 3D city and the rooms, loaded only when you go in and cleared when you leave
- `public/` 3D models, ground pictures and skies, listed in [CREDITS.md](CREDITS.md)
- `tools/` scripts that make those files small, the list of chosen models, and `make-thumbs.mjs` for the pictures in the build menu
