# Wall Bender — build notes

Wall Bender is a Canvas 2D free-kick cup with eight matches and 24 kick scenarios. The pitch, goals, teams, stadium, weather, and ball are drawn in code. A shared deterministic 3D simulation drives aim previews, flight, wall clearance, the keeper intercept, and the recorded kick statistics. During aiming, two Azure teammates show their decoy runs and the dock shows the kicker’s stamina. Stamina falls from 100% to 85% to 70% and limits spin to 8, 7, and 6 in either direction. Goals brighten the stands and send confetti over the goal end. Web Audio supplies the kick, net and crowd, whistle, and UI sounds.

## Shot modes

| File | Query | Scene |
| --- | --- | --- |
| 1-cover.jpg | `?shot=cover&seed=1` | Third kick of Stage 4 at 88:10. The ball is past the airborne wall, the keeper has committed left, and both trajectories are visible. |
| 2-aim.jpg | `?shot=aim&seed=1` | Setup for the same kick with the 70% preview, the keeper’s reaction fan, decoy runs, and the stamina readout. |
| 3-ladder.jpg | `?shot=ladder&seed=1` | Stage 4 scout card and all eight matches. Results and statistics come from nine simulated kicks in the first three stages. |
| 4-fulltime.jpg | `?shot=fulltime&seed=1` | Stage 4 finishes 3–1 with the keeper and ball visible beside the result panel and a crowd reaction over the goal. The kick stats and badge come from the simulation. |

## Verification

- **Physics and formatters passed.** Identical inputs produced identical trajectory points. Signed wind inputs from −10 to 10 m/s displayed nonnegative magnitudes and the matching direction. Clearance formatted as BLOCKED below 0.05 m and as a positive value at or above it.
- **Stage 4 cover passed.** At 24°, R+6, and a 5.4 m/s crosswind, the ball cleared the jumping four-player wall by 0.294 m and scored. All four defenders project about 28 pixels above their ground positions in the cover frame. The shot measured 2.105 m of curve, 1.390 m of wind drift, and 94.0 km/h.
- **Stamina and game flow passed in Node 24.** The stamina-limited sweep found a scoring route for all 24 kicks. Simulated pointer and keyboard events verified the spin limits on all three kicks, stamina reset on retry, pause and mute, aiming clock advance, a three-kick loss and retry, all eight wins at three goals apiece, and the Cup Champion screen.
- **Rendering checks passed in Node.** All four shot scenes rendered against a Canvas stand-in with zero overlaps between estimated HUD text bounds. The decoy arrows stayed above the aim dock in sampled runs across all stages. The stands flash and confetti drew for goal results and the full-time shot and faded in live play. The revised pitch markings were inspected in a wireframe render.
- **Static server handler passed.** Tests covered HTML and JavaScript MIME types, HEAD, missing files, malformed URLs, disallowed methods, and path traversal rejection. The environment rejected a real localhost listener with `EPERM`.
- **Final captures verified.** The coordinator’s four headless Chromium captures after the visual fixes are 1280 × 800 JPEGs. They range from 100,254 to 136,812 bytes and are each under 240,000 bytes.
- **Dossier reproducibility passed.** The coordinator ran `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` twice with the final JPEGs. Both runs exited 0 and produced the same SHA-256, `718994bf397d4ce6b5b9af0dfb8d437a3cfe1e6f15bb01aa2579ddf74648de2d`.
- **Source limits passed.** `game/` contains 67,235 bytes of source. The JavaScript files passed syntax checks. The game uses relative modules and contains no network URLs, eval, subprocess calls, or file writes.

## R2 — Broadcast camera and match context

The 105 × 68 m pitch uses a ground-plane homography with depth-scaled height and kit size. Both goals have visible posts, crossbars, and rear net frames. The far stand and lighting run horizontally behind the far touchline. The pitch includes both penalty areas, their spots and arcs, a halfway line, center circle and spot, and corner arcs and flags.

The render now fields 11 players per side, including Azure’s violet keeper. Existing players retain their world positions and motion. The added squad assigns wide and cover duties to one Azure player and adjusts Ember’s added roles with the existing wall size to keep 11 per side. During aiming, a dashed pass option points to the existing decoy runner and pressing arrows show Ember closing. The pass lane fades during flight. The cover places the ball at the simulated goal-line crossing and uses the existing cover instant for the airborne wall and diving keeper.

Physics, stages, keeper habits, the cover kick and its parameters, input, stamina, scoring, clock, cup flow, HUD tokens and values, ladder and title content, shot URLs, and screenshot files remained unchanged. The readability follow-up changes `game/src/render.js` and the CLEAR chip anchor in `game/src/hud.js`.

### Readability follow-up

1. Outfield players are 1.30× larger and keepers are 1.35× larger, with larger shirt numbers. Eight near-touchline advertising boards sit above a darker apron strip. The boards end at y=658, 2 px above the aiming dock.
2. The wall fans diagonally in the render with a 0.45 m depth offset per player and a wider lateral spread. Adjacent cover figures are 14.6–15.2 px apart, with four airborne poses and separate ground shadows.
3. The aim reaction tag and its leader moved left and down. The cover-stage aim tag spans roughly x=820–965 and y=535–555. The wedge stays in place and the target marker draws above the keeper.
4. The 4.5 px white no-spin guide now finishes 44.4 px to the right of the cover ball. The CLEAR chip sits left of both trajectory guides.
5. The far-post runner shifts toward the far side during flight. In the cover, the ball draws after the net, enlarged diving keeper, and outfield players. Its 11.92 px radius, goal-line crossing and ground shadow are preserved.

- **Syntax passed on Node 24.22.1.** Checked every `game/src/` module and both TypeScript entry points.
- **Four shot scenes passed Canvas stand-in checks.** All draw coordinates were finite. Estimated HUD and pitch-tag bounds had zero overlaps, including the moved aim fan label. The boards cleared the aim dock. Both complete goal frames, including the rear net frame, projected inside the canvas at 52.92 × 86.54 px. All eight stages retained 11 players per side.
- **Determinism passed.** Two independent cold-cache cover renders produced identical sequences of 16,368 recorded draw calls and coordinates.
- **Physics passed.** Stage 4 scored with 0.294 m wall clearance, 2.105 m curve, 1.390 m wind drift, and 94.003 km/h ball speed. The formatters passed. The stamina-limited sweep found a scoring route for all 24 kicks.
- **Dossier reproducibility passed.** Both local builds exited 0 with SHA-256 `7356678c0d70d36ff752050f8a04547f073764ddc470c412487c78a076edd470` using the existing R2 JPEGs. Actual browser appearance at 768 × 480 and 320 px wide remains for the coordinator’s recapture, which may change this hash.

## R3 — Playable build-up and finish

Each kick starts with Azure in possession. The player can select SAFE, SWITCH, or THROUGH-BALL with the arrow keys and pass with Space, or click a lane to pass directly. Up to two passes animate through moving receivers while Ember closes. The pitch and dock show stamina and pressure. Tired runners have tighter lanes, and tired pressers close more slowly. The existing angle, spin, and wind controls take over when the move ends.

The build-up applies explicit shot modifiers. A completed through-ball sets a keeper bias toward the approach side and scales down the jumping part of the wall’s reach. An interception spends kicker stamina, moves the restart 1.25 m farther out, narrows elevation to 18°–30°, and reduces the spin cap by two. The kick remains playable. `simulateTrajectory` is unchanged. `resolveKick` uses the existing wall and keeper helpers with optional modifiers that default to the R2 behavior.

The cover uses an attacking-third camera with two completed-pass markers, a late presser, and the ball at the goal-line crossing. The home goal is outside this close frame. The `aim` shot shows live build-up on the full pitch. The finishing dock adds a MOVE token, and FULL TIME shows completed passes, pressure outcome, and move grade alongside the crowd reaction.

Stage and keeper definitions, shot input behavior, scoring, the 8 × 3 cup structure, scoreboard and clock layout, title, ladder content, query names, and existing screenshots were preserved. This round changes `buildup.js`, `match.js`, `main.js`, `input.js`, `physics.js`, `render.js`, `hud.js`, `shots.js`, and these notes.

- **Syntax and source checks passed on Node 24.22.1.** Checked all game modules and both TypeScript entry points. Game source totals 87,943 bytes.
- **Canvas stand-in passed on all four shot modes.** Coordinates were finite and estimated HUD, dock, and pitch-tag bounds had zero overlaps. Both `aim` goal frames measured 52.92 × 86.54 px. The cover target goal measured 130.28 × 132.01 px. The four airborne wall players were 75.93–80.13 px tall and the ball radius was 14.50 px, with a ground shadow.
- **Determinism passed.** Each pair of independent cold-cache renders matched exactly, with 16,443 recorded calls for `cover` and 15,881 for `aim`.
- **Gameplay sweep passed.** All 72 first-pass branches across the 24 kicks had a scoring route when testing follow-up choices and timing under the stamina limits. A separate intercepted route also remained scoreable. The input-driven match finished 3–1 and advanced to Stage 2 after using both mouse and keyboard, including a goal from the intercepted restart.
- **Cover and neutral physics passed.** R3 scored with 0.520 m clearance, 2.105 m curve, 1.390 m drift, and 94.003 km/h speed. Neutral modifiers reproduced the R2 cover at 0.294 m clearance with the same curve, drift, and speed. All trajectory points and resolved outcomes matched the retained R2 physics for 120 additional comparisons.
- **Dossier reproducibility passed.** Both `MAKEFUN_OUTPUT_DIR=out node main.ts` runs exited 0 and produced SHA-256 `e3111e1951196d8e81690ce1c3afb9aec387dbdddc777cb773f36a534c4bf7c0` using the existing JPEGs. Browser readability at judge and 320 px sizes remains for the coordinator’s recapture, which may change this hash.

### R3 readability follow-up

Only `game/src/render.js` and these notes changed. Build-up lane tags draw above the players on opaque pills. Their placement searches on either side of the lane for space clear of sprites, stamina bars, and neighboring tags. Only the selected runner and nearest presser show stamina bars on the pitch, each with a larger dark backing. On the cover, the far-post runner moves left and down in the render, and the wall fans out horizontally with each shadow still under its player.

- **Canvas stand-in passed.** All coordinates were finite. The three aim tags intersected none of the 22 player sprite bounds or HUD and dock bounds. The cover wall’s adjacent centers were 30.50, 31.13, and 31.79 px apart. The tightest ribbon-to-wall gap was 9.79 px. The runner cleared the diving keeper’s bounding box by 13.57 px and the front post by 139.94 px. The ball radius remains 14.50 px.
- **Syntax and gameplay passed on Node 24.22.1.** All 10 game modules passed syntax. All 72 first-pass branches across the 24 kicks remained scoreable. The cover was still a goal with 0.520 m clearance, 2.105 m curve, 1.390 m drift, and 94.003 km/h speed.
- **Dossier reproducibility passed.** Both builds exited 0 with SHA-256 `bc0567f7e5bce283130cbdca150963b6a46f8e7780b9fcda21346d571e66c8e7` using the unchanged R3 captures. Appearance at judge sizes and 320 px remains for the coordinator’s recapture.
