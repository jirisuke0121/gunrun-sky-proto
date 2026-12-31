# Credits — Zombie Parkour Escape (空中回廊 追跡)

Made by jirisuke0121. The in-game list (home screen → クレジット / Credits) is generated from this file by hand: keep both in step.

## Software

| What | License | Where |
|---|---|---|
| three.js | MIT (notice kept in the bundled copy inside `index.html` / `canyon.html`) | rendering |

## 3D models

| What | Source | License / note |
|---|---|---|
| `assets/*-meshy-low.glb.gz` (HG, MG, SMG, SG, knife, ladder, zipline trolley, hook launcher, grapple anchor, smoke grenade), `assets/glove-meshy-fitted.glb.gz`, `assets/zombie-decayed-man*.glb`, `assets/zombie-decayed-woman*.glb`, `assets/zombie-old-worker*.glb`, `assets/zombie-hoodie*.glb` (townsfolk zombies) | Generated with Meshy | Free plan = CC BY 4.0 (credit required), paid plan = owned. **The credit line "Models created with Meshy – CC BY 4.0 License" is always shown**, so it is correct on either plan. |
| `assets/zombie-dog.glb.gz` (dog zombie) | Built by `tools/dog/build_dog.py` from two images the author generated with ChatGPT (`tools/dog/src/`: four-view drawing for the shape, fur sheet for the texture) | The author's own (no credit line needed) |
| `assets/human-gunrun-animated.glb.gz`, `assets/human-first-person-hands.glb.gz`, `assets/zombie-gunrun-*.glb.gz`, `assets/zombie-base.glb.gz` | Converted from the Unity Asset Store pack "Apocalypse (pack)" (`Character_Apocalypse`) through the author's Unity project GunRun | Unity Asset Store license. The Asset Store page of the pack must say "Standard" EULA (or its own EULA must allow this use) — see "Open checks". |

## Sound

| What | Source | License |
|---|---|---|
| `assets/sfx/hg*.m4a`, `mg*.m4a`, `sg*.m4a`, `smg*.m4a` (gunshots; lossless masters in `pool/assets/sfx/*.flac`) | The Free Firearm Sound Library (Ben Jaszczak and others), OpenGameArt.org, unprocessed (`tools/build_sfx_takes.py`) | CC0 |
| `assets/sfx/bite/*` | See `assets/sfx/bite/CREDITS.md` (RPG / Zombies / Swishes Sound Packs by artisticdude, Squish Sounds by EZduzziteh, 80 CC0 creature SFX by rubberduck, Punch and vocal sounds by qubodup) | CC0 |
| `assets/sfx/voice/*` | See `assets/sfx/voice/CREDITS.md` (adds Breathing Tired by mikeask, Fantozzi's Footsteps, 100 CC0 metal and wood SFX by rubberduck, 50 RPG sound effects by Kenney, and other CC0 uploads) | CC0 |
| `assets/music/determined-pursuit.m4a` (run music) | "Determined Pursuit (epic orchestra loop)" by Emma_MA, OpenGameArt.org (https://opengameart.org/content/determined-pursuit-epic-orchestra-loop), encoded from the WAV to AAC 96 kbps, otherwise unprocessed | CC0 |
| `assets/temple/temple-night.m4a`, `temple-dawn.m4a`, `temple-water.m4a` (temple map ambience) | "Crickets Ambient Noise - loopable" by Wolfgang_ (https://opengameart.org/content/crickets-ambient-noise-loopable), "Forest Ambience" by TinyWorlds (https://opengameart.org/content/forest-ambience), "Sea and river wave sounds" (VistulaShort) by RandomMind (https://opengameart.org/content/sea-and-river-wave-sounds), OpenGameArt.org. Cut, crossfaded into loops, mono, level-matched, encoded to AAC 40 kbps (water: low-passed at 5 kHz) | CC0 |
| `assets/sfx/impact/*` (window glass, barrel blast, shock item, hook; lossless masters in `pool/assets/sfx/impact/`) | See `assets/sfx/impact/CREDITS.md` (OpenGameArt.org packs by rubberduck, TinyWorlds, IgnasD, Spring Spring, EZduzziteh, BMacZero, bart and Joth), mixed by `tools/build_impact_sfx.py` | CC0 |
| `assets/sfx/gunrun-headshot.mp3`, `assets/combat-feedback/*.m4a` | From the author's Unity project GunRun (`Resources/GunRunAudio`) | Origin to be confirmed — see "Open checks" |

## Images and font

| What | Source | License |
|---|---|---|
| `assets/combat-feedback/feedback-medium.woff` | Noto Sans JP Medium, subset | SIL Open Font License 1.1 (`assets/combat-feedback/FONT-LICENSE.txt`) |
| `assets/challenge-score/*.webp`, `assets/combat-feedback/*.png`, `assets/minimap-rim.png`, `assets/lobby/*.svg` | The author's Unity project GunRun (UI art) and the author's own drawings | Origin of the Unity UI art to be confirmed — see "Open checks" |
| `assets/apple-touch-icon.png` | Artwork supplied by the project owner for the iPhone Home Screen icon | Supplied for use in Zombie Parkour Escape |
| `assets/temple/temple-roof.jpg`, `temple-wood.jpg`, `temple-stone.jpg` (temple map surfaces) | Tiny Texture Pack 1 (Roof 16, Wood 19) and Tiny Texture Pack 2 (Stone_05) by Screaming Brain Studios, OpenGameArt.org, 256 px, re-saved as JPEG | CC0 |
| `human-run-capture.js` (one running cycle, 24 poses; trial, `?runCapture=1`) | CMU Graphics Lab Motion Capture Database, motion 78_12, mocap.cs.cmu.edu (created with funding from NSF EIA-0196217), retargeted | Free to include in commercial products; the data itself may not be resold, even in converted form. Not CC0; approved by the owner as an exception (2026-12-31) |

## Open checks (not yet verified — owner to confirm before the Y8 upload)

1. **Meshy plan.** Which plan made the models? Either way the credit line is shown; if it was a paid plan the credit is optional.
2. **Unity Asset Store items** ("Apocalypse (pack)", Easy Weapons): open each Asset Store page and check that it carries the standard Asset Store EULA (no "Non-standard" label). Under the standard EULA an asset may be used when it is embedded in a game; a browser game ships its files in a form players can download, which the EULA does not address directly, so a publisher with its own terms should be read separately.
3. **GunRun UI art and `Resources/GunRunAudio` sounds** (Hit, Kill, DamageArrival, Medal, Milestone, Bonus, headshot): confirm who made them or which license they came with, and add it here.
4. Zombie voice from the Unity project is intentionally **not** shipped until its terms are confirmed (README, 2026-10-25).

Rule for new material: CC0 only, except items the owner approved by name (so far: the CMU running cycle in `human-run-capture.js`, 2026-12-31) (CC-BY-SA is excluded because its share-alike terms would reach the whole game). Add the source here in the same change.
