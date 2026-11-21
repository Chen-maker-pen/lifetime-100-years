# LIFETIME: 100 YEARS

A single-player Three.js, TypeScript, and Vite prototype set on Juniper Lane. The
starter home has an open front and a teal bed with an amber marker. The current scene uses Three.js geometry, procedural surface textures and
real-time shadows, so you can play before opening Blender.

## Run in the Codex workspace

1. Open a Codex terminal in this project folder. Install Node.js 22.12+ if
   `node --version` or `npm --version` is unavailable.
2. Run `npm install`, then `npm run dev`.
3. Open http://localhost:5173/ and leave the terminal running. Press **Control+C**
   in the terminal when you want to stop the server.

## Cameras

Choose a view in the HUD or press **V** to cycle.

- **Third-person** follows your avatar from a fixed elevated angle.
- **First-person** places the camera at eye level. Use the **arrow keys** to
  look and **WASD** to move relative to where you are facing. While asleep,
  the camera pulls back to show your character on the bed.
- **Drone** follows your avatar from overhead. Tap or hold **Q** to lower the
  camera and **R** to raise it. **WASD** still moves your character.

## Playtest

1. On a fresh save, look for a Time Wallet near 100.00 and an Awake status.
   Hold **W** to walk up the path into the open-front house, then **A** toward
   the bed. Verify the avatar moves, the camera follows, and walls block movement.
2. While awake, confirm the wallet drops and the world clock advances. At the
   default development rate, one real second advances five world days.
3. When the bed prompt appears, press **E**. The balance should hold steady
   while the world clock keeps advancing.
4. Reload the same URL while asleep. The game should restore your position,
   wallet, world time, sleep state, and clock speed. Press **E** to wake and
   confirm Life Burn resumes.
5. Change **Dev clock** to **1×** for a slow session, or leave it at **432,000×**
   to watch the life loop. The default rate empties a fresh wallet in about
   two hours of active awake play. At zero the avatar stops accepting input.
   Use a fresh private window or clear this site's storage to start over.

The save is stored in this browser for this address. Hidden tabs and closed
sessions pause the simulation. Multiplayer persistence, offline theft, police,
and powers are future features.

## Where to edit

- `src/surfaces.ts` generates the scene textures.
- `src/life.ts` defines the wallet, simulation time, and save format.
- `src/neighborhood.ts` builds the neighborhood, avatar, bed, and colliders.
- `src/main.ts` handles movement, camera, bed interaction, HUD, and autosave.
- `index.html` and `src/style.css` define the page and HUD.

Run `npm run build` to type-check the project and build it into `dist/`.
