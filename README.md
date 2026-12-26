# More Action for F1 Manager 2024 (Swofty Launcher)

Races that are more eventful: more safety cars and flags, more incidents, mechanical failures that bite, dynamic
weather and far more overtaking. And you don't miss any of it: an action card finds the best thing going on, takes the camera
there, and every race ends with its story. By Alex Sanchez.

- **Addon:** `alexs.f1m-more-action` 1.4.0, for F1 Manager 2024 (game version 1.11) on Swofty Launcher 1.12 or later
- **Settings:**
  - Intensity: Realistic, Spicy, Chaos, Mayhem or Custom.
  - With Custom, three more options pick the intensity of Race action, Strategy and Tyres separately. Mixes are not
    calibrated.
  - Edition: Standard, No extra punctures or pit errors, or Strategy.
  - A change applies the next time the game starts.
- **In race:** the action card, the end panel, the race story and the badge (below). They only show, and move the camera when
  you ask; they never change the race.

## The action card

In races and sprints, between your two drivers' panels, one card shows the best thing going on right now:

- **Battle:** two cars or more within a second of each other, with their gaps and the place they fight for.
- **Hunting:** a car closing in on the one ahead, lap after lap.
- **Climbing:** four places or more won on track in a few laps.
- **New leader** and **Retirement**, as they happen.

**WATCH** points the race camera at it, as a click on the timing tower does. **AUTO** keeps doing it by itself, as a TV director
would: each shot lasts ten seconds at least, and nothing moves in the pause, under a red flag or with a menu open. Move the
camera yourself and AUTO switches off: you are in charge. Your own cars show in white. With nothing going on, there is no card;
on the first lap and behind the safety car, when everybody runs together, battles don't count.

The buttons need the mouse. With a pad, **Auto camera** in the SWOFTY menu switches AUTO on and off, during a race too, and the
race story is a page of the same menu.

Settings: **Action card**, and **Auto camera** (off) for AUTO from the start of every race.

## The end panel and the race story

At the chequered flag, a panel gives the race an **action score** out of 100 (from QUIET to UNFORGETTABLE), with its safety cars,
red flags, retirements and overtakes, the two drivers who ran closest for longest and the biggest climb. The score is for the show, not for your
result: overtakes, lead changes and laps of battle count most, measured against the length of the race. **Race summary**
switches the panel off.

**Race story** is a page of the SWOFTY menu: the start, the lead changes, the safety cars, the retirements, the battles, the
climbs, the fastest lap and the finish, lap by lap. It is there during the race too, and the last race stays until the
next one ends, also in the team hub and after closing the game. A race you load half way through, or simulate part of, has no story,
score or end panel, since a part of it would be missing.

## The badge

The intensity and edition the game was started with, for a few seconds at the start of each session (**In-race badge**, and
**Badge sessions** for every session or race and sprint only).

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

A `pak` and `ui` addon: `paks/` holds the prebuilt Unreal pak sets, three blocks (race, strategy, tyres) for each intensity and
edition, and `swofty.json` mounts the ones the settings name (`paks` with `when`). `ui/` holds the interface, one JavaScript
module on Swofty Std (`std.race`, `std.events`, `std.ui`), and `registry/` its page of the SWOFTY menu. They change the game's race simulation data
(`F1Manager24/Content/RaceSim/...` and two pit stop error curves), never its database.

## Where the numbers live

The race simulation's numbers are made in the author's own pipeline, which is not in this repository: it builds the pak sets,
and a tool copies them here after comparing them package by package with the last version's.

## Working on it

```text
node --test tests/        the interface: whole made-up races through the card, the camera and the story (tests/sim.js)
```

Publishing is done by the author at https://publish.f1.swofty.net (the listing's publisher is his account).
