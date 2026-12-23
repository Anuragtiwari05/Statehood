# Statehood: Game Plan

A country-building strategy game that runs in the browser, on phone and laptop.
Running the country is the main game. War is the big danger.

**How to use this file:** build one stage at a time, in order. Do not start the next stage until the current one is fun, tested and saved in Git. All numbers are starting values, to be tuned by playing.

---

## 1. Story

For 150 years a foreign empire ruled this land. One night it leaves. Its officers quickly draw borders on a map, and they do it badly: villages are split, rivers are shared, and two countries claim the same port.

At midnight your flag goes up. You are the first leader of a new modern country, with little money, a small army and angry neighbours.

**The disputed port is the heart of the story.** Two countries want it from day one. It can be won by war, by a deal or by a vote in the world council.

All countries and leaders are made up.

| Leader | Personality |
|---|---|
| General Varko | Huge army, respects strength, attacks the weak |
| Queen Ilsa | Rich, owns the best ports, loves trade, leaves you if you go broke |
| President Tomas | Friendly and honest, never forgets a broken promise |
| Madam Zeyra | Polite on the phone, makes secret deals behind your back |

### Story phases
1. **Independence night:** the country has no cities yet. Choose its name, flag, government type and parliament design, then build the first city, which becomes the capital.
2. **First years:** railways, power, hospitals, small army.
3. **Rivalry:** border tension, trade deals, alliances.
4. **Crisis:** disaster, election or big war.
5. **Superpower:** lead the region by war, money or friendship.

---

## 2. Main loop

Build -> earn -> people ask for more -> you decide -> build again, while the neighbours watch for a weak moment.

### Main numbers, always on screen
- Money, and money per day
- Population
- Happiness (0 to 100)
- Country HP (0 to 100)

### Time
- The game is live, not turn by turn. While playing, 1 game day = 5 real seconds.
- Speed buttons: pause, 1x, 2x, 3x.
- The clock pauses inside parliament, on calls and in decision windows.
- **Money runs all the time, even when the game is closed.** While away, 1 game day = 10 real minutes. Costs run too, so a badly run country can lose money.
- On return, show a "While you were away" screen with money earned, money spent and population change.
- No attacks, elections or disasters happen while away. They wait until the player is back.

---

## 3. Map and resources

### The map
- One **imaginary** continent, not a real place. Five countries are drawn on it with clear borders: yours in the middle and one for each neighbour leader.
- Borders are straight and badly placed, because the empire drew them with a ruler. They cut rivers and run close to the coast.
- **Your country starts with no cities.**
- **Place names are Urdu words written in English letters.** New places must follow this.
  - Neighbours: Sangistan (General Varko), Gulzameen (Queen Ilsa), Sabzwadi (President Tomas), Zarkhez (Madam Zeyra).
  - Your states: Kohsar, Sunehra, Shadab, Sahil.

### The game has two views

**View 1: Country map (2D, opens first)**
- A flat, beautiful drawn map, like an illustrated atlas: land, sea, rivers, mountains, forests, borders and state names. No 3D here.
- Railways are only drawn lines. Cities are only drawn icons that get bigger with population, with name and population beside them.
- Tap empty land and press "Build a city here". Name it and drag a circle to choose its area. The cost is shown, and bigger costs more.
- The first city becomes the capital, marked with the player's flag.
- Tap a city to see a small card: name, population, money per day and an "Enter" button.

**View 2: Inside a city (3D, only after pressing Enter)**
- Zoom smoothly from the map into a full 3D city, with detailed models, good light, shadows, and day and night.
- The land matches the map: sea, river or hills in the same place.
- Main roads are already there. Nothing is reserved for the railway line, station, airport or port: the player, as the government, chooses where they go.
- Roads stop at the river. The player builds each bridge and picks its type: suspension, cable-stayed, arch, truss or beam (see section 5a). A bridge opens the land on the other side, and people build there only after that.
- A station stands beside the railway line, and a port only on the coast. Houses in the way move, which costs a little more. Main roads stay.
- A "Back to map" button is always visible.
- 3D loads only after Enter and is cleared from memory on exit.

### Land
- Resources are in different places: **oil, coal, iron, water, good farmland**. No country has everything, so countries must trade or fight.
- Ports can only be built on the coast. Land without sea has no port.
- A capital near a border is risky.
- **Shared river:** a country upstream can build a dam, and farms downstream get less water.

**Built so far:** Darya-e-Sitara comes from the snow of Sangistan, runs through a gap in the mountains into the player's lake, crosses the country and ends in Zarkhez. After day 240 General Varko can start a dam. It takes 150 days, and then keeps 60% of the water: farms close to the river grow up to 42% less, and on the map the river gets thin. The player can pay for the water (one year each time, free when he trusts the player), warn him (with a strong army he builds only a small dam) or let him. In a war no water deal counts. When Sangistan falls, the dam belongs to the player. Madam Zeyra, who is last on the river, asks for more water when the player has many farms on it: share it, sell it or say no.

### States
- The country is divided into states. Each has a mood (0 to 100) and a chief minister who supports or opposes you.
- People can demand a new state. If you agree, you bring a bill, name the state and choose its capital. When it passes, its border and name appear on the map. (Drawing the border by hand can come later.)

**Built so far:** all of this, under **Government > Chief ministers**. Each state has a chief minister with a name, a face, a party and a support from 0 to 100, which follows the happiness of the state. From 60 up they support the player: 3% more money from the state, and votes in parliament. Below 40 they are against the player and hold back 5%. The player can give money to the state, make a promise, or send a chief minister home. The last one makes people angry, and the Supreme court stops it when the state is not unhappy enough. An unhappy chief minister writes a letter. An election can bring the other party into a state. A new state gets its own chief minister.

---

## 4. Population and cities

Population is a number. There are no individual people on screen. Life is shown with city size, lit windows, small cars, trains, ships and smoke.

### Growth: the city score
Every city has a score from 0 to 100. It decides if people come or go.

| Part | Share | What counts |
|---|---|---|
| Jobs | 25% | Jobs compared with workers |
| Utilities | 20% | Power and water compared with what the city needs |
| Living conditions | 20% | Hospitals, schools, safety, cleanliness |
| Transport | 15% | Roads, station, airport, traffic |
| Space | 10% | Free area. Falls when the city is crowded |
| Location | 5% | River, coast, resources. Lower near a tense border |
| Weather | 5% | Climate and season |

If utilities are below 30, the score cannot go above 40.

**Each month**
- **Births and deaths:** (living conditions - 40) / 60 x 0.5%
- **Migration:** people move to cities with a score at least 10 higher.
  - Leaving = population x 0.05% x (score gap - 10), at most 2% a month.
  - The gap is measured to the best city. Then the people are shared between all the better cities.
  - A rail link makes migration 1.5x faster, still under the 2% limit.
  - Migration inside the country never creates or loses people.
- **Leaving the country:** if every city is below 35, some people leave.

**Growth has a cost.** More people need more power, water, jobs, homes and hospitals. The score of a fast-growing city falls unless the player keeps building.

**Villages.** Most people of a new country live in villages, not in cities. They follow the same migration rule, so a good city fills with people from the villages. New homes are only built at a certain speed, which limits how many can arrive in a day. When the villages are nearly empty, cities can only grow by births or by taking people from each other.

**Services.** The player builds power station, waterworks, hospital, school, police station, cleaning depot and factory once in each city, and makes them bigger when the city needs more. This works from the map card or inside the city.

### Weather
- Seasons change the need for power and the comfort of a city.
- **Drought** cuts water, **heat** raises power use, **heavy rain** can flood cities beside a river.
- A warning comes first, some days before.

### Localities
- Inside, a city is split into localities, each with its own score.
- New buildings appear in the best localities first, such as near a station.
- **Growing:** building sites, taller buildings, more traffic, more lights.
- **Shrinking:** empty buildings, dark windows, closed shops. The worst localities empty first.

**Built so far:** all of this. A locality is the land between four main roads. Each has its own name, such as Purana Shehr or Chandni Bazaar. Tap the ground in a city to see its card: score, what is good and bad there, buildings, empty houses and building sites. A station, hospital, school, police station, park, water and the middle of the city are good for a locality. A power station, factory, cleaning depot, army base and airport beside it are bad. New houses come first near a station, a hospital or a school that was built after this rule. Up to 12 building sites stand at one time, with a crane at the tall ones. Empty houses are grey, have boards in some windows, and stay dark at night.

### What the player sees
- **City card:** score, growth rate with an up or down arrow, people arriving and leaving, and the top 2 problems in simple words.
- **Country map:** a green or red arrow on each city, and thin moving lines that show where people are going: green for people who move to a city, red for people who leave one. A short note on the map says so, and a button hides the lines.

All numbers are in `src/game/balance.ts`.

### Building a city
- Choose the place and the size of its area on the country map. It must be on open land inside your own borders, not on mountains, not over another city.
- A bigger area costs more to build and more each day to run, but has room for more people.
- A new city fills quickly with people from the villages, then growth depends on its score.
- When the area is full, buildings get taller, or the player pays to expand.
- Every city keeps growing while the player is on the map, in another city, or away.

### Automatic, and built by the player
- **Automatic:** small roads, houses, shops, offices, towers, parks and traffic. They grow with population, from village to big city.
- **Built by the player:** railway lines, railway stations, bridges, airport, port, and in the capital also parliament, central bank and other government buildings.
- To build: pick from a menu, see a preview, green if allowed and red if not, rotate it, then confirm the cost.
- Each city saves a seed and everything the player placed, so it looks the same on return, only bigger.

### City levels
A city changes shape by itself as its population grows. New buildings rise with a short construction animation.

| Level | Population | Looks like |
|---|---|---|
| Village | under 10,000 | Huts, fields, one road |
| Town | 10,000 to 100,000 | Small houses, market, school |
| City | 100,000 to 1 million | Apartments, offices, hospital, station |
| Metro | over 1 million | Towers, stadium, airport, highways |

A railway and a factory near a village are the main way to turn it into a city.

More people means more tax, but also more need for food, hospitals, schools, power and jobs.

---

## 5. Railways

**River in the way:** the tracks stop at the river. A **railway bridge** (in the Bridges group) takes them over it, and the line on the map then leaves the city on that side when that is shorter.

**Direction:** trains leave a city on the side of the city they go to. A sign over each train says "To" or "From" that city. Cars stop at the crossing until the train has passed.

A railway can only join **two cities that both have a station**. Stations are built inside each city. The game finds the best way over the country map, or the player draws the line with a finger or mouse. On the map it is only a line. Trains are seen only inside a city: they arrive, stop at the station and leave.

Before building, show cost, expected passengers and expected profit per day.

- **Cost per map unit (2 km):** plain 30, forest 40, hill 80, mountain 200, bridge 160.
- **Passengers per day between two stations:**
  `0.05 x sqrt(popA x popB) / (1 + distance / 20)`, each pays 0.25.
- **Freight income:** +60 a day for joining a factory to a port.
- **Upkeep per day:** 1 per map unit, 3 in mountains.
- A line cannot run through water or leave the country. A closed line gives half of its price back.

Results the player should feel:
- **Good line:** joins big cities, factories and the port. Strong daily profit.
- **Okay line:** joins small towns. Small profit.
- **Bad line:** goes through mountains to empty land. Daily loss.

**Trains and timetable:** a new line starts with one train between its two cities. In a station the player opens **Trains**, picks where a train goes, which way it takes ("Sahilganj via Tajik") and how often it runs, from every hour to twice a day. More trains carry more people, up to what the cities need, and each one costs money for every kilometre. The timing board in the station shows exactly these trains.

A bad line can be extended or closed. Closing it makes that state angry. Lines near a border earn from trade but can be bombed.

---

## 5a. Stations and airports from the inside, upgrades, and unique bridges

Every number of this section is in `balance.ts`. **All of it is built.**

### Going inside
- Tap a station or airport in a city. A card shows its level, daily passengers, money per day, **Enter** and **Upgrade**.
- Enter opens a detailed 3D interior. The player looks around, zooms, switches floors and goes back. It is loaded only on Enter and cleared on exit.
- **Station:** platforms, tracks, trains arriving and leaving, ticket hall, waiting area, shops, signs, train timing board.
- **Airport:** check-in, security, waiting area, gates, shops, flight board, and planes visible through the glass. Planes land and leave by the flight board. The bag scanners and counters are made in code, because there was no free model with a good licence.

### Station upgrades
| Level | Platforms | Look | Cost |
|---|---|---|---|
| 1 | 2 | Simple roof, ground floor | 100 |
| 2 | 3 | Longer roof, footbridge | 300 |
| 3 | 4 | Full roof, upper floor with waiting hall and food court | 700 |
| 4 | 6 | Grand glass roof, two upper floors | 1500 |

Each platform handles one railway line, so more platforms let the player join more cities. A station from an older save keeps all its lines: it starts at the level that has room for them.

### Airport upgrades
| Level | Gates | Look | Cost |
|---|---|---|---|
| 1 | 2 | 1 runway, one floor | 800 |
| 2 | 4 | Upper floor for departures | 1500 |
| 3 | 8 | Second runway, bigger roof | 3000 |
| 4 | 12 | Second terminal, international flights | 6000 |

### Upgrade rules
- Show before and after, cost and building time, then ask to confirm.
- Show cranes and construction. The place earns 30% less until it is done.
- Never remove what the player already has, only add to it. The outside and the inside always match.
- Higher levels raise passengers, income, upkeep and the Transport score of the city.

### Unique bridges
- No two bridges in the game look the same, even of one type.
- Types: suspension, cable-stayed, arch, truss, beam. The game suggests types that suit the length, and the player chooses.
- Each design comes from a saved seed. It changes tower shape, height, cable pattern, arch curve, railings, colour and night lights.
- A new design is compared with every bridge that stands. If fewer than 3 of these features are clearly different, the game makes another one.
- The player picks one of 3 designs and names the bridge.
- Bridges may be built in code, with real proportions and realistic steel, concrete and cables.
- A railway bridge can be a truss, an arch or a beam. Names are Urdu, such as Pul-e-Noor, and the player can change them.

### Order of building
1. Station inside. 2. Station upgrades. 3. Airport. 4. Bridges. After each step: test, screenshots at every level, show the player. At least 30 frames per second on a phone.

### Just looking
An **eye button** in the city hides every menu, card and button, so that only the picture stays. One tap brings everything back.

---

## 6. Buildings

The player builds the station, airport, port and government buildings by hand. The others are placed for the player when they choose to pay for them.

| Building | Effect |
|---|---|
| Farm | Food |
| Mine or oil well | Resource |
| Factory | Money and jobs, needs resources and power |
| Power plant | Power for cities and factories |
| Port | Trade money |
| Hospital | Growth, happiness, fewer deaths in disease and disaster |
| School | Better workers, so more tax over time |
| Army base | Trains soldiers and tanks. 4 sizes: a bigger base trains more soldiers and costs more a day |
| Airport | Planes |

**Where they are built**
- **On the country map, as drawn icons:** farms on any good free land, and coal mines, iron mines and one oil well. Coal, iron and oil lie only in marked places. Each has 4 sizes.
- **Inside a city, in 3D:** power station, waterworks, hospital, school, police, cleaning depot, factory and army base. What was paid for on the map card gets its place by itself when the player enters the city: loud ones at the edge, the others near the people. Bigger sizes have more buildings.

**Food.** Villages feed about a third as many people as live in them, and farms feed the rest. Missing food is bought abroad every day and pushes prices up a little. Food that is left over is sold. Nobody starves.

**Factories** earn 70% without own coal, iron and oil, and up to 150% with all three. They stand still when power is short. What they do not need is sold abroad.

**Repairs.** A building wears out in 3 years. The first 25% has no effect, then it slowly drops to 40% of its work. A full repair costs 35% of the price. The player repairs one building, one city or everything, or lets the finance ministry do it every month.

---

## 7. Government buildings

The player builds these in the capital, where they stand as 3D landmarks. Tap one to go inside, or use the **Government** button at the top. The clock stops inside.

| Building | What the player does there |
|---|---|
| **Parliament** | Bring bills, debate, vote |
| **PM's office** | Read demands, notifications and the history book |
| **Central bank** (like the Federal Reserve or RBI) | Set the interest rate, borrow, print money |
| **Revenue office** | Set taxes, see where money comes from |
| **Finance ministry** | Budget day |
| **Supreme court** | Can block an unfair bill |
| **Defence HQ** | Army, border tension. See section 11 for the armies |

### Inside
Every building has a real 3D room behind its papers. **Look around** hides the papers. The clock stops inside.

| Room | Looks like |
|---|---|
| Parliament, American | The House in Washington: half circle of seats, marble and dark wood |
| Parliament, Indian | The old Lok Sabha: horseshoe of green benches, teak, stone lattice windows |
| Parliament, British | The House of Commons: green benches face to face |
| PM's office | The Oval Office |
| Central bank, revenue office, finance ministry | A bank hall with a vault, a counter hall, a meeting room with a long table |
| Supreme court | Red curtain, white columns and the long bench of the judges |
| Defence HQ | A war room with the real map of the game on the wall and the table |

In a vote the seats light up green or red, one after the other.

### Central bank rules
- **Low interest:** business and cities grow faster, but prices rise.
- **High interest:** prices stay steady, but growth slows.
- **Printing money:** instant cash, but prices rise for months and happiness falls.
- Show inflation as one number. Above 10%, people start to protest.
- **Loan:** up to the income of 120 days, at 3% more than the bank rate.

### Tax and happiness
- Normal tax is 10%. More tax brings money and makes people less happy. Lowering it works at once, raising it needs a bill when there is a parliament.
- Happiness (0 to 100) stands at the top. It follows life in the cities of each state, tax, prices, laws and what the player answered to letters. Below 25 people protest: less work, blocked streets.

### Parliament design
Chosen in the parliament room, at any time. It is only a look.

Built so far: American and British outside and inside. Indian has its own hall inside. **Outside it still needs a model** with a free licence (CC Attribution or CC0, GLB). Search for "Parliament of India", "Rashtrapati Bhavan" or "Indian palace sandstone".

| Style | Look |
|---|---|
| **Indian** | Red and cream sandstone, long rows of pillars, wide round or triangular hall |
| **American** | White stone, tall central dome, wide front steps |
| **British** | Gothic stone, pointed towers, tall clock tower beside a river |

These are realistic buildings **inspired by** each style, not exact copies. The inside also changes: curved rows for Indian and American, two sides facing each other for British.

The design is only a look. It does not change power or bonuses.

---

## 8. People's demands

Demands are the tasks of the game. They come from real problems in the player's country, never at random. If hospitals are short, people ask for hospitals. The player cannot say yes to everyone.

They come as letters: at most one a month, at most 3 open, and only while somebody plays. A letter without an answer for 90 days counts as a no. When the problem is solved another way, the people thank the player.

| Demand | If you agree | If you refuse |
|---|---|---|
| "We want our own state" | That area is happy, others may ask too | Protests, work slows |
| "Our hospitals are too few" | Costs money, health improves | More deaths in the next disease |
| "Our village has no train" | Costs money, may earn later | They vote for the opposition |
| "Farmers want higher prices" (when many leave the villages) | Farmers happy, city food costs more | Farmers block roads |
| Any other service is too small, such as water or schools | Costs money, it gets built or bigger | People there are angry for half a year |
| "Taxes are too high" / "Everything gets more expensive" | Lower tax / higher bank rate | People everywhere are angry |
| "Our buildings fall apart" / "We live too close together" | Repairs / new land | People there are angry |

---

## 9. Politics

### Government type
| Type | Good | Bad |
|---|---|---|
| Democracy | Happier people, more tax | Bills need votes |
| Socialist | Cheap hospitals and schools | Business earns less |
| Dictatorship | Bills pass instantly, cheap army | People can revolt |

**Built so far:** democracy and socialist change with a bill. Power can be taken at any time: it makes people unhappy for a year, and three leaders trust the player less. A dictator signs bills alone and has no elections. When happiness stays below 34 for 60 days, people take the parliament: democracy again, 34 seats, and a fifth of the money is gone. A new country chooses its name, type and parliament at the start.

### Bills
1. Choose a bill, such as raising tax, making a new state or growing the army.
2. The opposition objects, for reasons that fit the situation.
3. Change the bill, promise something in return, or push the vote.
4. Members vote. Show the count seat by seat.
5. If it passes, the country changes. If it fails, support drops.

**Built so far:** tax, new state, and nine laws: school meals, eight-hour day, cheap homes, city buses, clean rivers, fair prices for farmers, bigger army, ban on protests, taking land without paying. The Supreme court stops the last two and any tax above 18%.

**Promises** have 180 days. A kept one makes people happy. A broken one costs happiness and 2 seats, and stands in the history book.

### Budget day
Once a game year, split the money between army, health, education and railways. The budget is 8% of what the country earns. A quarter for each is normal.

### Elections
Every 4 game years. Give speeches and make promises. The game stores every promise. Broken promises cost votes next time.

**Built so far:** 30 days of speeches, 5 in all. In each state the player says what was done, or promises something that this state really needs. Seats go to the states by people. 51 seats win. With 40 to 50 a small party offers help and wants one promise. With less, no bill passes until people vote again after 90 days. Elections never happen while the player is away.

---

## 10. Neighbours

- **Call a leader:** trade, borrow, team up, warn or apologise.
- **Visit a country:** takes longer, builds more trust, and shows how strong they are.
- **Leaders remember** help, insults and broken deals.
- **Border tension meter** for each neighbour (0 to 100). It rises with insults, army movement and broken deals, and falls with trade and talks. War is only likely above 80.
- **World council:** countries vote to support or punish someone.
- **Sanctions:** stop trade without fighting.

### Notifications
Each one is caused by something in the game and needs a decision.

| Notification | Choices |
|---|---|
| "Varko called your country weak on TV" | Ignore, insult back, move army to border |
| "Your friend Ilsa signed a deal with your enemy" | Call her, offer a better deal, cut trade |
| "Soldiers seen near your port" | Defend, warn, strike first |
| "Flood in Tomas's country" | Send help, ignore, attack |

Attacking over a small insult makes other countries stop trading. Ignoring everything makes the player's own people think they are weak.

**Built so far:** all of this, under the **World** button. Also news about the disputed port, a letter that Madam Zeyra hid, a loan that is due, a demand before a war, and peace offers. At most 2 wait at once, about one each 40 days, and each waits 25 days. The leaders have drawn faces and their own way of talking. The council has 15 votes and meets every 150 days.

**The disputed port** is Bandar-e-Noor, where the gulf begins, at the border with Gulzameen. It brings money each day. The player can buy it from the Queen, win a vote for it, or ask for it after a war. Prices abroad grow with the people in the player's cities.

---

## 11. War

- Every country has a flag and an HP bar. At zero HP, the country falls and the winner's flag goes up.
- Armies have their own HP.
- Control is tap and send: tap your army, tap a target, and they fight on their own.

| Target | Effect |
|---|---|
| Port | Some HP loss, less money |
| Army base | New units come slower |
| Airport | No planes until repaired |
| Railway | Less money, slower army movement |
| Capital | Biggest HP loss, best defended |
| Army | That army loses HP |

- **Peace talks:** take land, money or a promise.
- **Captured land isn't free:** people there may rebel until treated well.

**Built so far:** all of this, on the map. New armies need free soldiers, up to 4 armies of 6,000. The rest guard the cities. Armies walk faster with a railway and fight better at home. Planes need an airport and an army base. Broken places are repaired after 60 days. Allies send an army. When the player's country falls, the game can go back to the day before the war.

---

## 12. Disasters, projects and endings

- **Disasters:** flood, earthquake, drought, cyclone, disease. Location makes sense, so floods happen near rivers.
- **Big projects:** bullet train, giant dam, space mission, world sports event.
- **World ranking:** richest, strongest and happiest country in the game.
- **History book:** the game writes your story, such as "Year 4: lost the port. Year 6: took it back." Record events from stage 1.
- **Endings:** Conqueror (by war), Peacemaker (by friendship), Tycoon (by money), Fallen (removed by people or enemies).

---

## 13. Look and feel

**Country map**
- A flat illustrated atlas: inked coast, tinted borders, drawn mountains and trees, and good lettering. Sharp at every zoom.

**Inside a city**
- **Realistic style, like a modern city-builder.** No low-poly or toy look.
- Buildings, trees, trains and ships are real GLB models with PBR textures, at the correct real-world scale. Never boxes, cones or cylinders.
- Natural land: blended grass, soil, rock and snow textures, dense forests, and roads that follow the land.
- Water with waves, reflections, depth colour and shore foam.
- HDRI sky, warm sunlight, soft shadows, light fog in the distance, ambient occlusion, soft bloom and filmic tone mapping.
- Day and night, with lit windows and street lights at night.
- A tilted camera, close enough to see building details, with smooth zoom.
- Low, Medium and High graphics settings. Phones start on Low. Target 30 fps on a phone and 60 fps on a laptop.

**Everywhere**
- The player's flag marks the capital and captured land.
- Menus must be readable on a phone, with big buttons and short text.

---

## 14. Tech

- React, TypeScript, Vite
- Canvas 2D for the country map
- Three.js inside cities, loaded only after Enter. It is used directly, without React Three Fiber, so that everything can be cleared from memory on exit
- Zustand for game state
- Vitest for testing the rules
- Cloudflare Workers for hosting
- Save on the device first (IndexedDB), with a version number in every save

### Code rules
- Keep game rules in `src/game/` as plain TypeScript with no React or Three.js in it.
- Keep the 2D map in `src/map/`, 3D cities in `src/world/` and menus in `src/ui/`.
- Put every balance number in `src/game/balance.ts`.
- Write tests for money, railway profit, population growth and time away.

### Phone speed
- Target 30 fps or more on a mid-range Android phone.
- Draw repeated objects (trees, houses) with instancing.
- Show simpler models when zoomed out.
- Compress 3D models (GLB). Load building styles only when needed.
- Check the licence of every free model used, and list them in `CREDITS.md`.

---

## 15. Stages

### Stage 0: Look test
Done. It showed that the game needs two views, a drawn map and a realistic 3D city.

### Stage 1: Map, cities and money
Built in this order, and shown after each step:
1. The 2D map, with building and naming a city.
2. Enter and Back, with roads and automatic growth in the 3D city.
3. Placing railway line, station, airport, port, bridges and government buildings.
4. Joining two cities by rail and earning money from it.

All four steps are done. The city score, services and weather rules are done and stand on the city card. Services, army base, farms, mines and repairs are done too, and so are the arrows and moving lines on the map, localities, building sites and empty houses. Saving and time away work from step 1.
**Done when:** founding cities, joining them and watching money and people grow feels fun.

### Stage 2: People
States, moods, chief ministers, demands, new state borders. *Done.*
**Done when:** the player has to say no to someone and feels it.

### Stage 3: Politics
Government types, three parliament designs, government buildings, bills, central bank, budget day, elections. *Done except the outside of the Indian parliament.*
**Done when:** a bill can fail and the player wants to try again.

### Stage 4: Neighbours
Leaders, calls, visits, trade, notifications, tension meter, shared river, disputed port, world council, sanctions. *Done.*
**Done when:** the player trusts one leader and dislikes another.

### Stage 5: War
Armies, HP, targets, peace talks, captured land. *Done.*
**Done when:** war is exciting but costs enough that peace is tempting.

### Stage 5a: Insides, upgrades and bridges
Section 5a, in its own order. *Done.*
**Done when:** every station, airport and bridge is a place worth looking at.

### Stage 6: Big finish
Disasters, big projects, ranking, history book screen, endings.
**Done when:** a full story can be played from independence night to an ending.
