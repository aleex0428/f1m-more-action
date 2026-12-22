# More Action for F1 Manager 2024 (Swofty Launcher)

Races that are more eventful: more safety cars and flags, more incidents, mechanical failures that bite, dynamic
weather and far more overtaking. By Alex Sanchez.

- **Addon:** `alexs.f1m-more-action` 1.3.5, for F1 Manager 2024 (game version 1.11) on Swofty Launcher 1.12 or later
- **Settings:**
  - Intensity: Realistic, Spicy, Chaos, Mayhem or Custom.
  - With Custom, three more options pick the intensity of Race action, Strategy and Tyres separately. Mixes are not
    calibrated.
  - Edition: Standard, No extra punctures or pit errors, or Strategy.
  - A change applies the next time the game starts.
- **In race:** a badge with the intensity and edition at the start of each session (In-race badge, and Badge sessions
  for every session or race and sprint only), and a summary at the chequered flag of every race and sprint: safety
  cars, virtual safety cars, red flags, retirements and overtakes (Race summary). Both only show; they never change
  the race.

## Custom tracks and your saves

Custom tracks (the Swofty Launcher ones such as Adelaide, Jerez and the rest) race with the race data of the base
track they are built on, so More Action applies there just as it does on that base track. More Action never writes
to your save or the game database, only to the race simulation files, so turning it on or off won't damage a career.
The only risk with a custom track is turning its addon off while the track is still on a career's calendar (the
launcher warns you).

## Mods that don't mix with it

More Action reworks the race simulation, so don't use it together with another race-sim mod such as Realistic Racing
(Overtake.gg): its `RRacing` paks change the same race simulation, and a startup crash was reported with both
installed. To go back to a clean game, move its `RRacing` files out of `Content\Paks`. Realistic Racing also ships a
modified `F1Manager24.exe`: if you installed it, restore the original too (Steam: Properties > Installed Files >
Verify integrity of game files).

## How it is built

A `pak` addon: `paks/` holds twelve prebuilt Unreal pak sets (`<intensity>_<edition>.pak/.utoc/.ucas`), and
`swofty.json` mounts the one the two settings name (`paks` with `when`). They change the game's race simulation data
(`F1Manager24/Content/RaceSim/...` and two pit stop error curves), never its database.

## Where the numbers live

The mod is made in the author's own pipeline, `C:\Users\alexs\Desktop\Games Mods\games\F1Manager24\` (see its
`CONTEXTO.md`): the numbers are in `build/variants.py`, the texts in `build/docs.py`, the roadmap in `build/roadmap.md`,
and `powershell -File build/build.ps1 -Version X.Y` builds `dist/vX.Y/`. This folder is the Swofty Launcher addon made from
that build: `python -I tools/f1m.py import-dist X.Y --apply` copies its twelve variants in as the pak sets, after comparing
them package by package with what is here (1.3 compares equal to what Swofty published).

## Working on it (this project)

```text
python -I tools/f1m.py inventory f1m-more-action        what each set holds and how the sets differ
python -I tools/f1m.py check f1m-more-action            the manifest, every set and every combination of settings
python -I tools/f1m.py pack f1m-more-action             dist/alexs.f1m-more-action-<version>.zip for publishing
python -I tools/f1m.py install f1m-more-action          (plan only; --apply installs it in an F1 Manager 2024 profile)
```

Publishing is done by the author at https://publish.f1.swofty.net (the listing's publisher is his account).
