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
