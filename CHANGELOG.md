# 1.4.0

More Action makes the action; now it also makes sure you don't miss it. The race simulation is exactly the 1.3.5 one.

**Added**
- **The action card.** In races and sprints, one card between your drivers' panels shows the best thing going on: a battle, a
  hunt, a climb, a new leader or a retirement, with the cars and their gaps. **WATCH** takes the camera there.
- **AUTO.** The camera follows the action by itself, as a TV director would, with shots of ten seconds at least. Move the
  camera yourself and it switches off. Off by default; the **Auto camera** setting turns it on for every race, and works during
  one too: the card's buttons need the mouse, so it is the way with a pad.
- **The race story.** A page of the SWOFTY menu tells the race lap by lap: the start, lead changes, safety cars, retirements,
  battles, climbs, the fastest lap and the finish. The last race stays, also in the team hub and after closing the game.
- **An action score** out of 100 for every race, for the show and not for your result.

**Changed**
- **A new end of race:** the one-line summary is now a panel with the score, the counts, the closest rivals and the biggest
  climb, and a button to the race story.
- The badge has the same new look.
- The settings of the badge and the race summary act at once when changed in the SWOFTY menu.
- Needs Swofty Std 1.2 (Swofty Launcher 1.12 or later).

**Fixed**
- **The badge and the summary asked for a font the game doesn't have** (its heavy one, in italics), so they could show in
  another one. They use the game's own heavy font now.
- **The summary stayed on screen** with the game's HIDE UI, over a menu or over the results.
- **Half a race could count as a whole one:** left before its end, started again, or with part of it simulated.

# 1.3.5

The "No extra punctures or pit errors" edition covers hits too, and a tidier race summary and badge for Custom.

- **Race summary with Custom:** it now also says the three levels it was raced with (race, strategy and tyres).
- **Shorter Custom badge:** the levels go on a second line, so the badge takes about half the width.
- **"No extra punctures or pit errors" also covers hits and spins.** A fresh tyre never punctures from wear, but a hit, a
  spin or a lockup can ruin it, and that edition still made it easier. What those do to the tyres is now exactly the base
  game's. The other editions don't change. The edition applies after you close the game and start it again with Play: the
  badge says NO EXTRA PUNCTURES when it's on.

# 1.3.4

Softer tyres, a new Intensity "Custom", and the race summary and badge.

- **Softer tyres** in all four intensities, after reports of tyres lasting under 3 laps (and soft tyres overheating after 4
  at Singapore). Three things were eased: overheating wears the tyre less, tyres heat up more slowly, and wear per
  corner is lower. The thermal window and the difference between soft and hard are unchanged, and the Strategy edition
  keeps its sharper cliff.
- **Intensity "Custom"**: pick Realistic, Spicy, Chaos or Mayhem separately for three blocks, with three new options:
  - **Race action**: incidents and crashes, race control and flags, overtaking, the weather itself, failures and camera.
  - **Strategy**: the AI's strategy and how it reads its tyres, tactics, pit stops and pit-stop errors, the AI's weather
    forecast and the AI's retirements.
  - **Tyres**: thermal window, heating, compounds, wear, green track, degradation cliff and punctures.
  The Edition applies to all three blocks. Crashes can't be a block of their own: the game shares their files with the
  rest of race action (overtaking, flags, weather...), so they sit in Race action.
- Mixes are not calibrated like the four intensities: they combine blocks tuned separately, so expect them to feel less
  balanced. The badge shows "CUSTOM" and "RACE X · STRATEGY Y · TYRES Z".
- The Overtake.gg ZIP (manual install, no launcher) keeps the four intensities only, without Custom.

- Race summary: at the chequered flag of every race and sprint, for 10 seconds, what it had: safety cars, virtual
  safety cars, red flags, retirements and overtakes ("CLEAN RACE" when none). Setting **Race summary** turns it off.
  It doesn't show for a save loaded with the race already running, since the count would be partial.
- The in-race badge takes the intensity's colour (Realistic green, Spicy amber, Chaos orange, Mayhem red) and fades
  in and out. New setting **Badge sessions**: every session (as before) or race and sprint only.
- README: More Action doesn't mix with other race-sim mods such as Realistic Racing, whose paks change the same race
  simulation (a startup crash was reported with both installed), and how to go back to a clean game.

# 1.3.3

A small release: the race simulation is exactly the 1.3.2 one (the 12 pak sets are unchanged).

- The manifest links the public repository (github.com/aleex0428/f1m-more-action), so the Addon Browser shows a
  Source code button.
- A note on custom tracks and your saves in the README and the Overtake.gg files: custom tracks race with their base
  track's race data, so More Action applies there too, and it never writes to your save or the game database.
- The in-race badge also shows when you load a save with a session already running.
- (Author's pipeline) A README placeholder written with capitals now stops the build instead of being published.

# 1.3.2

Still no database: compatibility is exactly as in 1.3.

**Added**
- A living tyre: a narrower thermal window, faster heating and cooling, soft and hard that really differ in window
  and life, per-corner wear, overheating that hurts and a green track. No extra degradation cliff: that stays the
  Strategy edition's signature.
- The AI reads the tyre it has: it cuts a run sooner and cools down before destroying it.
- Fuel and engine: a full tank costs corner speed, and engine temperature drives engine wear.
- An in-race badge (Swofty Launcher): the intensity and edition for a few seconds at the start of every session.
  Setting **In-race badge** turns it off.

**Improved**
- Chaos and Mayhem: about 15% more incidents (2.13x and 2.42x the base game); what each one costs is unchanged.
- Overtaking: a worse driver has real chances, mildly in Realistic and strongly in Mayhem.
- Strategy edition: the tyre cliff hits wear only and leaves the thermal window alone.

**Fixed**
- "No extra punctures or pit errors" now also leaves pit stop duration as the base game ships it.
- The setting descriptions fit the Addon Browser's 255-byte limit.

Several of these pieces come from the cancelled 1.4 (archived in the author's pipeline), taken one by one and
without its database changes.

# 1.3.1

- **Fixed: the "No extra punctures or pit errors" edition now really keeps punctures exactly as the base game
  ships them.** Since 1.3 the circuit character still spread punctures around the calendar in that edition (the
  calendar average was right, each track was not). Only the four `*_no-pit-puncture` pak sets change, and only
  in the per-track puncture multiplier; every other set is the 1.3.0 one.
- Texts: the numbers for pit stop mistakes, fault spread and the variant summaries come from the values the mod
  ships (some were hand-written and out of date since 1.3), and the Career Overhaul note gives the real reason
  (same pak chunk).
- New logo, "Velocidad": MORE / ACTION in a heavy italic with red speed trails, same colours as before
  (`docs/icon.py` draws it; the 1.3.0 logo is kept as `docs/icon-1.3.0.png`).
- Built from the 1.3 sources rebuilt in the author's pipeline and checked against the 1.3 snapshot (identical
  before the fix); the cancelled v1.4 is archived there, not included.

# 1.3.0

- More Action 1.3 for F1 Manager 2024 (game version 1.11) as one Swofty Launcher addon. Its twelve variants are now
  two settings, **Intensity** (Realistic, Spicy, Chaos, Mayhem) and **Edition** (Standard, No extra punctures or pit
  errors, Strategy), instead of twelve files. Published in the Addon Browser on 14 Dec 2026.
