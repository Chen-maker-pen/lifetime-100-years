# LIFETIME: 100 YEARS

LIFETIME is a Myanmar-inspired 3D life simulation for the browser. Explore
Thazin Village, follow the mountain trails, and travel to Mandalay. Keep track
of your remaining time and earn kyat by farming, trading, and taking on
activities around the village.

[Play LIFETIME on Vercel](https://lifetime-100-years.vercel.app/)

This README describes the current development build. Features shown here may
reach the public demo in a later release.

## Screenshots

**Single Player home screen**

![Single Player home screen](single-player.jpg)

**Multiplayer home screen**

![Multiplayer home screen](multiplayer.jpg)

**Exploring Nyaung Grove**

![Exploring Nyaung Grove](nyaung-grove.jpg)

**Farming in the Activities Journal**

![Farming in the Activities Journal](farming-activities.jpg)

**Third-person view of Thazin Village**

![Third-person view of Thazin Village](thazin-village.jpg)

### Mountain Rest House artwork

![Mountain Rest House exterior with a timber veranda and broadleaf trees](mountain-rest-house.jpg)

![Lantern lighting inside the Mountain Rest House at night](mountain-rest-house-night.jpg)

*Blender views of the Mountain Rest House artwork used in the game.*

## Features

- **Explore Myanmar-inspired landscapes.** Walk the lanes of Thazin Village,
  explore the West Forest and mountain trails, and travel to Mandalay by road.
  Switch between first-person, third-person, and drone cameras.
- **Farm and trade.** Use oxen and a plow to prepare straight field rows,
  plant and water rice, then harvest, mill, and sell it. Buy supplies and sell
  collected goods at village and town shops.
- **Build a house.** Find tools and materials, preview pieces on a grid, and
  assemble a house in Guided or Free Build mode.
- **Play solo or with friends.** Solo profiles keep browser-local saves.
  The Friends World mode uses invite codes, lobbies, and nearby chat when a
  compatible multiplayer service is configured.
- **Experience a changing world.** The shared game clock drives daylight,
  seasons, and crop growth. Game interfaces include English and Burmese labels.

## Tech stack

| Layer | Technology |
| --- | --- |
| Game logic and interface | TypeScript, HTML, CSS |
| 3D rendering and assets | Three.js, WebGL 2, Blender, glTF/GLB |
| Development and production build | Node.js, npm, Vite |
| Solo saves | Browser local storage |
| Multiplayer | WebSockets, Cloudflare Workers and Durable Objects |
| Web hosting | Vercel |

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173/). Use **WASD** or the arrow keys to
move, **E** to interact, and **V** to cycle camera views.

Run `npm run build` to type-check and create the production site in `dist/`.
Run `npm run preview` to preview that build locally.

### Thazin Village street slice

Open [localhost:5173/thazin.html](http://localhost:5173/thazin.html) for the
walkable street slice: village path, stilt house with stairs, bamboo fence and
gate, and the paddy-field edge. Click the scene to look with the mouse.

| Key | Action |
| --- | --- |
| **WASD**, **Shift** | Walk, jog |
| **V** | First Person / Third Person |
| **F** or hold right-click | Aim (closer camera, thin reticle, minimap hidden) |
| **E** | Open or close the bamboo gate |
| **L** | Day, sunset, night |
| **M**, **P**, **R** | Sound, FPS overlay, restart the Solo timer |

Add `?light=day`, `?light=night`, `?view=first` or `?stats` to the URL to start
in that state.

### Thazin Village farming loop

Open [localhost:5173/farm.html](http://localhost:5173/farm.html) for the first
playable farming loop: plant a row of rice seedlings in the tutorial plot, carry
water from the river in two pots on a carrying pole, water the row, cut it two
game days later, mill the paddy, sell the rice at the village market, then buy a
post and the coconut-and-banana offering and raise the main house post
(ဦးသျှောင်တိုင်) on your house lot. More posts and the floor follow.

| Key | Action |
| --- | --- |
| **E** | Use what is in front of you (pick up, plant, fill, water, cut, mill, sell, buy, raise a post) |
| **B** | Show or hide the Bag |
| **1**–**5** | Buy at the market stall |
| **G** | Put the carrying pole and pots down (also the on-screen button) |
| **Mouse click** | Click the pots, a row, the cart, an ox, U Ba Hla or a stall: a menu lists everything that fits right now. Pick one (click or 1–9) and the farmer walks there and does it. WASD or Esc stops it |

One game day lasts 24 real minutes. Sleep on the mat in the family house after
19:00 to pass the night. The game saves to browser storage every 10 seconds and
after every job; **Save**, **Load** and **New game** are in the footer.

Add `?dev` to the URL for a developer time skip: **T** adds 6 game hours and
**Shift+T** adds one day.

Code lives in `src/thazin/farm/`. `logic.ts` holds every rule as a command
(`apply(command, player, village)`) with no three.js or DOM, so a multiplayer
server can run the same code later. Each player's Bag, Kyat and Time Wallet are
saved apart from the shared village (fields, house, cart and game time).
Prices and timings are in `rules.ts`.

#### Chapter 2: the first bag of rice from your own field

Selling the tutorial rice opens the chapter. A loose board on the family house
veranda needs a plank, and U Ba Hla lends you his two oxen and his cart.

1. Talk to U Ba Hla by his gate and choose **Start Your Own Field**.
2. Call both oxen outside the fence (**E**; one stops for another mouthful),
   lift the plough beside the field hut with both hands, lay it on the back of
   the cart, then yoke the oxen to the cart.
3. Sit up front (**E**) and drive: **W**/**S**, **A**/**D** to steer, **E** to
   stop and get down. A small sign says whether the land beside you can be
   ploughed, and how far it is to the river and the mill.
4. Unload the plough, unyoke the oxen from the cart and yoke them to the plough.
   **E** lowers and raises the plough; the first furrow sets the field length.
   Turn on the grass and plough beside it along the faint guide line; three
   rows is the goal, more are allowed. **X** unyokes.
5. Pick seedlings on the side toolbar (**2**), bend for the first hill, then hold
   **E** and walk the row. Fill both pots at the riverbank, set the pole down
   at the field (**G**) and pour pot by pot; wet rows go dark.
6. Rows ripen two game days after their first watering. Cut them with the
   sickle (**3**), load the sack on the cart, drive to the mill, hand it over,
   take the rice bag back to the cart and sell it at the market.
7. Buy a plank, open Build Mode at the house (**Q**), choose the loose board
   and fit it (**E**).

Rules for the chapter are in `chapter.ts` (pure commands, like `logic.ts`); the
controller is `story.ts`, the oxen, cart and plough models are in `rigs.ts`, and
the field, drops and veranda board are drawn by `fieldscene.ts`. With `?dev`,
**Chapter 2 start** (or `farm.html?dev&chapter=2`) jumps straight to the
chapter as if the tutorial were finished.

The multiplayer service runs on a Cloudflare Worker.
To point a build at a different compatible Worker, set `VITE_FRIENDS_URL` before building.

