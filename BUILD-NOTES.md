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
