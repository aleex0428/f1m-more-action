// More Action's interface. None of it touches the simulation, which lives in the pak sets.
// - The action card (1.4.0): in a race or sprint, the best thing going on right now - a battle, a hunt, a climb, a new
//   leader, a retirement - and WATCH points the race camera at it. AUTO does it by itself, as a TV director would, until
//   the player moves the camera.
// - The race story (1.4.0): what happened, lap by lap, with an action score out of 100. A page of the SWOFTY menu; the
//   last race is kept in a hidden option, so the hub and the next start of the game have it too.
// - The end panel: at the chequered flag, the score, the counts and the best of the race.
// - The badge: at the start of a session, the intensity and edition the game was started with.
// Everything is read from std.race and std.events. The two brains, director() and story(), are plain functions of
// what they are told, so the tests play whole races through them.
define(["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });

    const BADGE_MS = 6000;
    const PANEL_MS = 14000;
    const FADE_MS = 500;
    const INTENSITY = { realistic: "REALISTIC", spicy: "SPICY", chaos: "CHAOS", mayhem: "MAYHEM", custom: "CUSTOM" };
    const LEVELS = { realistic: "REALISTIC", spicy: "SPICY", chaos: "CHAOS", mayhem: "MAYHEM" };
    const EDITION = { standard: "", "no-pit-puncture": "NO EXTRA PUNCTURES", strategy: "STRATEGY" };
    const RACES = { race: true, sprint: true };
    const LAST = "last_story"; // the hidden option the last race's story is kept in
    const LAST_MAX = 7000;     // characters: the launcher takes 16 KB a change

    // ---- small things ----

    // The options Play built the pak sets with. Each view of the game runs load() again, and a setting changed in
    // the SWOFTY menu reaches std.option at once, while the pak sets stay the ones of the game's start. The registry
    // Play wrote holds the values it built with, so it says what is loaded. Read only; if it is not there (another
    // launcher version), fall back to std.option.
    function builtOptions(std) {
        try {
            const reg = std.game && typeof std.game.registry === "function" ? std.game.registry() : null;
            const me = reg && Array.isArray(reg.addons) ? reg.addons.find((a) => a && a.id === std.addon.id) : null;
            return me && me.options ? me.options : null;
        } catch (e) {
            return null;
        }
    }

    function plural(n, one, many) {
        return n + " " + (n === 1 ? one : many);
    }

    function num(v) {
        return typeof v === "number" && isFinite(v) ? v : null;
    }

    function codeOf(car) {
        const d = car && car.driver;
        if (d && (d.code || d.lastName))
            return String(d.code || d.lastName).toUpperCase().slice(0, 4);
        return car && num(car.driverId) !== null ? "#" + car.driverId : "?";
    }

    function lapTime(seconds) {
        if (num(seconds) === null || seconds <= 0)
            return "";
        const ms = Math.round(seconds * 1000);
        const s = Math.floor(ms / 1000) % 60;
        return Math.floor(ms / 60000) + ":" + (s < 10 ? "0" : "") + s + "." + ("00" + (ms % 1000)).slice(-3);
    }

    // running on track, so it can fight and the camera can go to it
    function racing(car) {
        return !!car && car.status === "running" && !car.finished && !car.inPit && !car.inGarage && num(car.position) !== null;
    }

    // How far a car is behind the one ahead, in seconds. Swofty Std gives none for a lapped car; two cars as many laps down
    // are still racing each other.
    function gapTo(car, ahead) {
        if (!car || !ahead)
            return null;
        if (num(car.interval) !== null)
            return car.interval;
        const by = num(car.gap) !== null && num(ahead.gap) !== null && (car.lapsBehind || 0) > 0 && car.lapsBehind === ahead.lapsBehind ? car.gap - ahead.gap : null;
        return by !== null && by >= 0 ? by : null;
    }

    // What of the game's own is over the race view, which Swofty Std does not tell: its options menu (and the SWOFTY menu in
    // it), a radio question that darkens the screen, or its HIDE UI. Found by the names the game gives them; if one changed,
    // the card would only stay where it is.
    function overlaid(std) {
        if (std.menu && std.menu.isOpen)
            return true;
        try {
            return typeof document !== "undefined" && !!document.querySelector(".OptionsMenu_root, .Settings_root, .RaceView_commBackground, .ControlPanel_container.hideUI, .ControlPanel_bg.hideUI");
        } catch (e) {
            return false;
        }
    }

    // Something shown for a while: "in" (fading in), then "out" (fading out) for FADE_MS, then gone.
    function shown(std, ms) {
        const self = { phase: null, timer: null };
        const clear = () => { if (self.timer) self.timer.remove(); self.timer = null; };
        self.show = () => {
            clear();
            self.phase = "in";
            self.timer = std.after(ms, () => {
                self.phase = "out";
                self.timer = std.after(FADE_MS, () => { self.phase = null; self.timer = null; });
            });
        };
        self.hide = () => { clear(); self.phase = null; };
        self.fade = () => (self.phase === "out" ? "ma-fade-out" : "ma-fade-in");
        return self;
    }

    // ---- the director: what is the best thing going on? ----

    const CLOSE = 1.0;        // seconds: a battle
    const APART = 1.3;        // it goes on until the gap is this
    const SETTLE = 8;         // seconds of race a pair must hold to be one
    const HUNT_FROM = 4.0;    // seconds behind: from here a faster car is hunting
    const HUNT_RATE = 0.35;   // seconds a lap it takes out
    const CLIMB = 4;          // places passed on track...
    const CLIMB_LAPS = 4;     // ...in this many laps
    const NEWS_MS = 12000;    // a new leader or a retirement shows for this long...
    const NEXT_MS = 5000;     // ...or this, with another waiting
    const STALE_MS = 30000;   // one that has waited this long is old
    const HOLD_MS = 8000;     // a card stays at least this long while it holds
    const LEAST_MS = 3000;    // ...and this long even if it doesn't: at 16x a battle comes and goes in a blink
    const GRACE_MS = 1500;    // a thing that stops may only be catching its breath
    const BETTER = 15;        // points another must have over it
    const RESTART = 40;       // seconds of race after a safety car before battles count again
    const SHOWN_CARS = 4;

    function placeScore(position) {
        return position <= 1 ? 30 : position <= 3 ? 22 : position <= 6 ? 15 : position <= 10 ? 8 : 0;
    }

    function pairOf(a, b) {
        return Math.min(a.carId, b.carId) + "|" + Math.max(a.carId, b.carId);
    }

    function director() {
        const pairs = new Map();  // pairOf() -> seconds of race together
        const laps = new Map();   // carId -> its interval to the same car ahead at each of its last laps
        const passes = new Map(); // carId -> its last passes: { lap, was: its place before }
        let news = [];
        let card = null;
        let since = 0;
        let gone = null;          // when the thing on the card stopped
        let clock = null;         // race time of the last look
        let quietUntil = 0;
        let quiet = false;

        function reset() {
            pairs.clear();
            laps.clear();
            passes.clear();
            news = [];
            card = null;
            since = 0;
            gone = null;
            clock = null;
            quietUntil = 0;
        }

        function place(car) {
            return { carId: car.carId, driverId: car.driverId, code: codeOf(car), position: car.position, colour: car.team ? car.team.colour : null, player: !!car.isPlayer };
        }

        function battles(cars, dt) {
            const found = [];
            let group = [];
            let gaps = [];
            const live = new Set();
            const close = (gap) => { // closes the group under way and starts another
                if (group.length > 1)
                    found.push({ cars: group, gaps });
                group = gap ? [gap] : [];
                gaps = [];
            };
            for (let i = 0; i < cars.length; i++) {
                const car = cars[i];
                const ahead = cars[i - 1];
                if (!racing(car)) {
                    close(null);
                    continue;
                }
                const gap = gapTo(car, ahead);
                const key = ahead ? pairOf(ahead, car) : ""; // the same battle when they swap places
                const held = pairs.get(key) || 0;
                if (ahead && racing(ahead) && gap !== null && gap >= 0 && gap < (held > 0 ? APART : CLOSE)) {
                    live.add(key);
                    pairs.set(key, held + dt);
                    if (held + dt >= SETTLE) {
                        if (!group.length)
                            group = [ahead];
                        group.push(car);
                        gaps.push(gap);
                        continue;
                    }
                }
                close(car);
            }
            close(null);
            for (const key of Array.from(pairs.keys()))
                if (!live.has(key))
                    pairs.delete(key);
            return found.map((f) => {
                // a long train: its tightest four
                let from = 0;
                if (f.cars.length > SHOWN_CARS) {
                    const width = (k) => f.gaps.slice(k, k + SHOWN_CARS - 1).reduce((a, b) => a + b, 0);
                    for (let k = 1; k + SHOWN_CARS <= f.cars.length; k++)
                        if (width(k) < width(from) - 0.5)
                            from = k;
                }
                const some = f.cars.slice(from, from + SHOWN_CARS);
                const gaps_ = f.gaps.slice(from, from + SHOWN_CARS - 1);
                const first = some[0].position;
                const tight = gaps_.indexOf(Math.min.apply(null, gaps_));
                const mine = some.findIndex((c) => c.isPlayer);
                return {
                    type: "battle",
                    ids: some.map((c) => c.carId),
                    cars: some.map((c) => place(c)),
                    gaps: gaps_,
                    text: (f.cars.length > 2 ? f.cars.length + " cars " : "") + (first === 1 ? "for the lead" : "for P" + first),
                    target: some[mine >= 0 ? mine : tight + 1].carId, // yours, or the one attacking closest
                    score: 40 + placeScore(first) + 6 * Math.min(some.length - 2, 2) + 15 * (1 - Math.min(1, gaps_[tight])) + (mine >= 0 ? 12 : 0),
                };
            });
        }

        function hunts(cars) {
            const out = [];
            for (let i = 1; i < cars.length; i++) {
                const car = cars[i];
                const ahead = cars[i - 1];
                const seen = laps.get(car.carId);
                const gap = gapTo(car, ahead);
                if (!seen || seen.ahead !== ahead.carId || seen.gaps.length < 3 || gap === null || gap < CLOSE || gap > HUNT_FROM || !racing(car) || !racing(ahead))
                    continue;
                const g = seen.gaps;
                const rate = (g[0] - g[g.length - 1]) / (g.length - 1);
                if (rate < HUNT_RATE)
                    continue;
                out.push({
                    type: "hunt",
                    ids: [car.carId, ahead.carId],
                    cars: [place(car), place(ahead)],
                    gaps: [gap],
                    text: rate.toFixed(1) + " s a lap faster",
                    target: car.carId,
                    score: 30 + 0.7 * placeScore(ahead.position) + 8 * Math.min(rate, 1.5) + (car.isPlayer || ahead.isPlayer ? 10 : 0),
                });
            }
            return out;
        }

        function climbs(cars, lap) {
            const out = [];
            for (const car of cars) {
                const list = (passes.get(car.carId) || []).filter((x) => x.lap > lap - CLIMB_LAPS);
                passes.set(car.carId, list);
                const won = list.length && racing(car) ? list[0].was - car.position : 0; // what it has kept
                if (won < CLIMB)
                    continue;
                const over = Math.max(1, lap - list[0].lap + 1);
                out.push({
                    type: "climb",
                    ids: [car.carId],
                    cars: [place(car)],
                    gaps: [],
                    text: won + " places in " + plural(over, "lap", "laps"),
                    note: num(car.startPosition) !== null && car.startPosition > car.position ? "started P" + car.startPosition : "",
                    target: car.carId,
                    score: 34 + 3 * Math.min(won, 8) + 0.5 * placeScore(car.position) + (car.isPlayer ? 10 : 0),
                });
            }
            return out;
        }

        // The state now: s = std.race.session, cars = std.race.cars, now = the wall clock in ms. Gives the card, or null.
        function look(s, cars, now) {
            const time = num(s.raceTime);
            const dt = time !== null && clock !== null && time > clock ? Math.min(time - clock, 30) : 0;
            if (time !== null && clock !== null && time < clock - 5)
                reset(); // another race
            clock = time;
            const neutral = s.safetyCar || s.vsc || s.redFlag;
            if (neutral)
                quietUntil = (time || 0) + RESTART;
            quiet = neutral || (time || 0) < quietUntil;
            if (quiet)
                laps.clear(); // bunching up behind the safety car is no hunt
            const lap = num(s.lap) || 0;
            const over = s.state === "chequered" || s.state === "finishing" || s.state === "finished";
            news = news.filter((n) => n.shown !== null || now - n.at < STALE_MS);
            if (news.length && news[0].shown !== null && now - news[0].shown >= (news.length > 1 ? NEXT_MS : NEWS_MS))
                news.shift();
            if (news.length && news[0].shown === null)
                news[0].shown = now;
            let all = news.slice(0, 1).map((n) => n.card);
            const fighting = battles(quiet || lap < 2 ? [] : cars, dt);
            if (!quiet && lap >= 2 && !over)
                all = all.concat(fighting, hunts(cars), climbs(cars, lap));
            if (over)
                all = [];
            // the same thing as the card on screen, as it is now
            const same = card && all.find((c) => c.type === card.type && c.ids.filter((id) => card.ids.indexOf(id) >= 0).length >= Math.min(2, card.ids.length));
            const best = all.reduce((a, b) => (!a || b.score > a.score ? b : a), null);
            const flash = best && (best.type === "leader" || best.type === "out");
            let next = same || null;
            if (same) {
                gone = null;
            } else if (card && !neutral && !over && card.type !== "leader" && card.type !== "out" && card.ids.every((id) => racing(cars.find((c) => c.carId === id)))) {
                gone = gone === null ? now : gone;
                if (now < Math.max(since + LEAST_MS, gone + GRACE_MS) && !flash)
                    return card; // as it was
            }
            if (best && best !== same && (!same || (best.score > same.score + BETTER && now - since >= HOLD_MS) || flash))
                next = best;
            if (next !== same) {
                since = now;
                gone = null;
            }
            card = next;
            return card;
        }

        return {
            reset,
            look,
            card: () => card,
            // a car completed a lap: how far it is from the car ahead
            lap(cars, carId) {
                const i = cars.findIndex((c) => c.carId === carId);
                const car = cars[i];
                const ahead = cars[i - 1];
                const gap = gapTo(car, ahead);
                if (quiet || !ahead || gap === null || !racing(car) || !racing(ahead)) {
                    laps.delete(carId);
                    return;
                }
                const seen = laps.get(carId);
                const gaps = seen && seen.ahead === ahead.carId ? seen.gaps.concat(gap).slice(-4) : [gap];
                laps.set(carId, { ahead: ahead.carId, gaps });
            },
            // it passed somebody on track; was: its place before
            pass(carId, lap, was) {
                passes.set(carId, (passes.get(carId) || []).concat({ lap, was }).slice(-30));
            },
            leader(car, passed, lap, now) {
                news = news.filter((n) => n.card.type !== "leader");
                news.push({ at: now, shown: null, card: { type: "leader", ids: [car.carId], cars: [place(car)], gaps: [], text: "lap " + lap, note: passed ? "passes " + codeOf(passed) : "", target: car.carId, score: 95 } });
            },
            out(car, position, lap, now) {
                const c = place(car);
                c.position = position;
                news.push({ at: now, shown: null, card: { type: "out", ids: [car.carId], cars: [c], gaps: [], text: "lap " + lap, note: "out of the race", target: null, score: car.isPlayer ? 98 : 90 } });
            },
        };
    }

    // ---- the camera: WATCH, and AUTO ----

    const SHOT_MS = 10000;    // a shot lasts at least this
    const ANSWER_MS = 3000;   // the camera has this long to get there
    const LATE_MS = 15000;    // getting there later than that is not its answer any more
    const DOWN_MS = 8000;     // the game takes this long to leave a car that is out

    // race = std.race. std.race.session.focusedCar holds the DRIVER's id: the game keeps `focusedDriver`, and compares it
    // with driverID in its own timing tower.
    function camera(race, log) {
        let auto = false;
        let cut = -SHOT_MS;    // when the last shot began
        let expect = null;     // the driver the camera was sent to and has not reached
        let sent = 0;
        let focus = null;      // the driver it was on at the last look
        let deaf = 0;
        let aim = null;        // the last driver it was sent to
        let down = null;       // since when the car it is on is out

        function go(carId, now) {
            const car = race.car(carId);
            if (!car || !race.follow(carId))
                return false;
            cut = now;
            sent = now;
            expect = aim = car.driverId;
            return true;
        }

        return {
            get auto() { return auto; },
            on(card) {
                const at = race.session.focusedCar;
                return !!card && at !== null && card.cars.some((c) => c.driverId === at);
            },
            watch(card, now) { return !!card && card.target !== null && go(card.target, now); },
            set(on) {
                auto = !!on;
                deaf = 0;
                cut = -SHOT_MS;
                focus = race.session.focusedCar;
                expect = null;
            },
            // Four times a second. still: nothing should move the camera now (the pause, a red flag, a page over the race).
            // loose: the game itself is placing it (the grid, a restart), so a move is nobody's.
            look(card, now, still, loose) {
                const at = race.session.focusedCar;
                const on = race.carOfDriver ? race.carOfDriver(focus) : null;
                down = on && on.status !== "running" ? (down === null ? now : down) : null;
                if (loose) {
                    focus = at;
                    expect = null;
                    return;
                }
                if (at !== focus) {
                    const mine = at === expect || (at === aim && now - sent < LATE_MS);
                    const lost = down !== null && now - down < DOWN_MS; // the car it was on is out: the game moved it
                    if (auto && !mine && !lost && focus !== null && at !== null) {
                        auto = false;
                        log("the player moved the camera: AUTO off");
                    }
                    if (mine)
                        deaf = 0;
                    expect = null;
                    focus = at;
                    down = null;
                }
                if (expect !== null && now - sent > ANSWER_MS) {
                    expect = null;
                    if (auto && ++deaf >= 3) {
                        auto = false;
                        log("the camera does not answer: AUTO off");
                    }
                }
                if (!auto || still || expect !== null || !card || card.target === null || now - cut < SHOT_MS)
                    return;
                if (at !== null && card.cars.some((c) => c.driverId === at))
                    return; // already there
                go(card.target, now);
            },
        };
    }

    // ---- the story ----

    const TAGS = { start: "START", lead: "LEAD", sc: "SAFETY CAR", vsc: "VSC", red: "RED FLAG", out: "RETIREMENT", fast: "FASTEST LAP", battle: "BATTLE", climb: "CLIMB", finish: "FINISH" };
    const MOST = 60;
    const SWAP = 10; // seconds of race

    function word(score) {
        return score >= 85 ? "UNFORGETTABLE" : score >= 70 ? "THRILLING" : score >= 50 ? "LIVELY" : score >= 30 ? "STEADY" : "QUIET";
    }

    // Out of 100, for the show and not for the player's result. A short race is not marked down for being short: what
    // grows with the distance is measured against it. Set by eye until real races say more: each one logs its numbers.
    function scoreOf(n) {
        const laps = Math.max(5, n.laps || 0);
        const long = 57 / laps;
        const part = (v, full, points) => points * Math.min(1, v / full);
        return Math.round(part(n.overtakes * long, 120, 40) + part(n.lead * Math.sqrt(long), 8, 15) + part(n.battle / laps, 6, 20) +
            Math.min(10, 4 * n.sc + 2 * n.vsc + 5 * n.red) + part(n.dnf, 5, 10) + part(n.climb, 10, 5));
    }

    function story(info) {
        const n = { sc: 0, vsc: 0, red: 0, dnf: 0, overtakes: 0, lead: 0, battle: 0, climb: 0, laps: 0 };
        const e = [];             // [lap, type, text]
        const together = new Map(); // "a|b" -> { a, b, laps, last, place } two cars within a second at the end of a lap
        const open = {};          // the safety car, the VSC and the red flag that are out: their line and lap
        const climbed = new Set();
        const gone = new Set();
        const swaps = new Map();  // pairOf() -> when they last swapped places
        let started = false;
        let leader = null;
        let rival = null;         // a new leader not settled yet: { id, at }
        let last = null;          // the last flag's name
        let fast = null;
        let best = null;          // the longest battle
        let top = null;           // the biggest climb
        let done = false;

        // closing: the lines of the end always have their place
        function add(lap, type, text, closing) {
            const line = [Math.max(1, lap || 1), type, text];
            if (closing || e.length < MOST)
                e.push(line);
            return line;
        }

        function ended(key, lap) {
            const o = open[key];
            if (!o)
                return;
            delete open[key];
            o.line[2] = "Out for " + plural(Math.max(1, lap - o.lap), "lap", "laps");
        }

        return {
            n,
            get done() { return done; },
            // Four times a second. now: seconds of race, or of the wall where the game has none.
            look(s, cars, now) {
                if (done)
                    return null;
                n.laps = num(s.totalLaps) || n.laps;
                const lap = num(s.lap) || 1;
                if (!s.safetyCar && last !== "safety-car")
                    ended("sc", lap);
                if (!s.vsc && last !== "vsc")
                    ended("vsc", lap);
                if (!s.redFlag && last !== "red")
                    delete open.red;
                if (!started && lap >= 2 && cars.length) {
                    started = true;
                    const moved = cars.filter((c) => racing(c) && num(c.startPosition) !== null && c.startPosition > 0).map((c) => ({ c, by: c.startPosition - c.position }));
                    const up = moved.reduce((a, b) => (!a || b.by > a.by ? b : a), null);
                    const down = moved.reduce((a, b) => (!a || b.by < a.by ? b : a), null);
                    const parts = [];
                    if (up && up.by >= 2)
                        parts.push(codeOf(up.c) + " gains " + up.by + " places");
                    if (down && down.by <= -2)
                        parts.push(codeOf(down.c) + " loses " + -down.by);
                    if (parts.length)
                        add(1, "start", parts.join(", "));
                }
                // the lead: a change that lasts a few seconds, so a flicker of the timing is none
                const first = cars.find((c) => c.position === 1);
                let changed = null;
                if (first && leader === null) {
                    leader = first.carId;
                } else if (first && first.carId !== leader) {
                    if (!rival || rival.id !== first.carId)
                        rival = { id: first.carId, at: now };
                    if (now - rival.at >= 3) {
                        const old = cars.find((c) => c.carId === leader);
                        const passed = this.passedFor && this.passedFor.id === first.carId && now - this.passedFor.at < 15 ? old : null;
                        leader = first.carId;
                        rival = null;
                        this.passedFor = null;
                        if (lap >= 2) {
                            n.lead++;
                            add(lap, "lead", passed ? codeOf(first) + " passes " + codeOf(passed) + " for the lead" : codeOf(first) + (old && old.inPit ? " takes the lead as " + codeOf(old) + " stops" : " takes the lead"));
                            changed = { car: first, passed };
                        }
                    }
                } else {
                    rival = null;
                }
                return changed;
            },
            passedFor: null, // the car that passed the leader on track: { id, at }
            flag(name, lap) {
                const repeat = name === last;
                last = name;
                if (done || repeat)
                    return;
                if (name === "safety-car" && !open.sc) {
                    n.sc++;
                    open.sc = { lap, line: add(lap, "sc", "On track") };
                } else if (name === "vsc" && !open.vsc) {
                    n.vsc++;
                    open.vsc = { lap, line: add(lap, "vsc", "On track") };
                } else if (name === "red" && !open.red) {
                    n.red++;
                    open.red = true;
                    add(lap, "red", "The race is stopped");
                } else if (name === "red-ended") {
                    delete open.red;
                } else if (name === "safety-car-ended") {
                    ended("sc", lap);
                } else if (name === "vsc-ended") {
                    ended("vsc", lap);
                }
            },
            overtake(car, passed, position, now) {
                if (done)
                    return;
                if (position === 1 && car)
                    this.passedFor = { id: car.carId, at: now };
                // two cars side by side swap places again and again: one overtake
                const key = car && passed ? pairOf(car, passed) : null;
                const again = key !== null && now - (swaps.has(key) ? swaps.get(key) : -1e9) < SWAP;
                if (key !== null)
                    swaps.set(key, now);
                if (!again)
                    n.overtakes++;
            },
            out(car, position, lap) {
                if (done || !car || gone.has(car.carId))
                    return;
                gone.add(car.carId);
                n.dnf++;
                add(lap, "out", codeOf(car) + " is out" + (position ? " from P" + position : ""));
            },
            fastest(car, time, lap) {
                if (!done && car)
                    fast = { code: codeOf(car), time, lap };
            },
            climb(car, text, lap) {
                if (done || climbed.has(car.carId))
                    return;
                climbed.add(car.carId);
                add(lap, "climb", car.code + ", " + text);
            },
            // a car completed lap `lap` within a second of the one ahead
            lap(cars, carId, lap, neutral) {
                if (done || neutral || lap < 2)
                    return;
                const i = cars.findIndex((c) => c.carId === carId);
                const car = cars[i];
                const ahead = cars[i - 1];
                const gap = gapTo(car, ahead);
                if (!racing(car) || !racing(ahead) || gap === null || gap >= CLOSE)
                    return;
                n.battle++;
                const key = pairOf(car, ahead);
                const t = together.get(key) || { laps: 0, last: 0, place: 0 };
                t.a = codeOf(ahead);
                t.b = codeOf(car);
                t.laps++;
                t.last = lap;
                t.place = ahead.position;
                together.set(key, t);
                if (!best || t.laps > best.laps || (t.laps === best.laps && t.place < best.place))
                    best = t;
            },
            // The best so far, for the end panel while the last cars are still coming in.
            sum(cars) {
                top = null;
                for (const c of cars) {
                    const by = num(c.startPosition) !== null && num(c.position) !== null && c.status !== "dnf" && c.startPosition > 0 ? c.startPosition - c.position : 0;
                    if (by >= 2 && (!top || by > top.by))
                        top = { by, code: codeOf(c), from: c.startPosition, to: c.position };
                }
                n.climb = top ? top.by : 0;
                return {
                    v: 1, race: info.race, kind: info.kind, laps: n.laps, intensity: info.intensity, edition: info.edition, levels: info.levels,
                    score: scoreOf(n), n: Object.assign({}, n),
                    battle: best && best.laps >= 3 ? { a: best.a, b: best.b, laps: best.laps, place: best.place } : null,
                    climb: top ? { code: top.code, from: top.from, to: top.to } : null,
                    e: e.map((x) => x.slice()),
                };
            },
            // The end: the lines only it can tell. Gives the whole story.
            finish(cars, lap, flagged) {
                const last_ = n.laps || lap;
                if (!done) {
                    done = true;
                    ended("sc", last_);
                    ended("vsc", last_);
                    const long = Array.from(together.values()).filter((t) => t.laps >= 5).sort((a, b) => b.laps - a.laps).slice(0, 3);
                    for (const t of long)
                        add(t.last, "battle", t.a + " and " + t.b + ", " + t.laps + " laps within a second", true);
                    if (fast)
                        add(fast.lap || last_, "fast", fast.code + ", " + lapTime(fast.time), true);
                    const order = cars.filter((c) => num(c.position) !== null).sort((a, b) => a.position - b.position);
                    const won = order[0];
                    const second = order[1];
                    if (won && won.position === 1 && (flagged || won.finished)) {
                        const margin = second && !second.lapsBehind && num(second.gap) !== null && second.gap > 0 ? ", " + second.gap.toFixed(second.gap < 1 ? 3 : 1) + " s ahead of " + codeOf(second) : second ? " ahead of " + codeOf(second) : "";
                        add(last_, "finish", codeOf(won) + " wins" + margin, true);
                    }
                    e.sort((a, b) => a[0] - b[0]); // stable: what happened in one lap stays in order
                }
                return this.sum(cars);
            },
        };
    }

    // The story as the hidden option keeps it, and back. Too long a race loses its smallest lines first.
    function pack(s) {
        const copy = Object.assign({}, s, { e: s.e.slice() });
        for (const type of [null, "climb", "start", "battle", "lead", "out"]) {
            if (type)
                copy.e = copy.e.filter((x) => x[1] !== type);
            const text = JSON.stringify(copy);
            if (text.length <= LAST_MAX)
                return text;
        }
        return "";
    }

    function unpack(text) {
        try {
            const s = typeof text === "string" && text ? JSON.parse(text) : null;
            const ok = s && s.v === 1 && Array.isArray(s.e) && s.n && typeof s.score === "number" && s.e.every((x) => Array.isArray(x) && x.length === 3);
            return ok ? s : null;
        } catch (e) {
            return null;
        }
    }

    // ---- what it looks like ----

    const KINDS = { battle: "BATTLE", hunt: "HUNTING", climb: "CLIMBING", leader: "NEW LEADER", out: "RETIREMENT" };
    let now_ = () => Date.now();
    let current = null; // this view's race, for the menu's page

    function classOf(key) {
        return INTENSITY[key] ? "ma-" + key : "ma-unknown";
    }

    // bare: four in a row, only their names; the line over them says the place they fight for
    function Chip(h, car, key, bare, many) {
        return h("div", { key: "car" + key, className: "ma-chip" + (car.player ? " ma-me" : "") },
            h("div", { className: "ma-chip-team", style: car.colour ? { backgroundColor: car.colour } : {} }),
            bare || !car.position ? null : h("span", { className: "ma-chip-place" }, "P" + car.position),
            h("span", { className: "ma-chip-code" }, many ? car.code.slice(0, 3) : car.code));
    }

    function Card(props) {
        const std = props.std;
        const h = std.h;
        const card = props.card();
        if (!card)
            return null;
        const cam = props.camera;
        const row = [];
        card.cars.forEach((c, i) => {
            if (i)
                row.push(h("span", { key: "gap" + i, className: "ma-gap" }, card.gaps[i - 1].toFixed(1)));
            row.push(Chip(h, c, i, card.cars.length > 3, card.cars.length > 2));
        });
        if (card.note)
            row.push(h("span", { key: "note", className: "ma-note" }, card.note));
        const there = cam.on(card);
        return h("div", { className: "ma-card ma-card-" + card.type + " " + props.tone + (std.race.session.paused ? " ma-up" : "") },
            h("div", { className: "ma-card-line" },
                h("span", { className: "ma-card-kind" }, KINDS[card.type]),
                h("span", { className: "ma-card-text" }, card.text),
                h("div", { className: "ma-auto" + (cam.auto ? " ma-on" : ""), onClick: props.onAuto },
                    h("div", { className: "ma-dot" }), h("span", null, cam.auto ? "AUTO ON" : "AUTO"))),
            h("div", { className: "ma-card-line ma-card-cars" }, row,
                card.target === null ? null
                    : there ? h("div", { className: "ma-watch ma-there" }, h("span", null, "ON IT"))
                    : h("div", { className: "ma-watch", onClick: props.onWatch }, h("span", null, "WATCH"))));
    }

    function numbers(n) {
        return [[n.sc, "SC"], [n.vsc, "VSC"], [n.red, "RED"], [n.dnf, "DNF"], [n.overtakes, n.overtakes === 1 ? "OVERTAKE" : "OVERTAKES"]];
    }

    function battleText(b) {
        return b ? b.a + " and " + b.b + ", " + b.laps + " laps" : "Nobody for long";
    }

    function climbText(c) {
        return c ? c.code + ", P" + c.from + " to P" + c.to : "Nobody gained 2 places";
    }

    function title(text) {
        return text ? text.charAt(0) + text.slice(1).toLowerCase() : "";
    }

    function EndPanel(h, s, className, onStory) {
        return h("div", { className: "ma-end " + classOf(s.intensity) + " " + className },
            h("div", { className: "ma-meter" }, h("div", { className: "ma-meter-fill", style: { width: Math.max(1, Math.min(100, s.score)) + "%" } })),
            h("div", { className: "ma-end-top" },
                h("span", { className: "ma-score" }, String(s.score)),
                h("div", { className: "ma-end-word" },
                    h("span", { className: "ma-word" }, word(s.score)),
                    h("span", { className: "ma-label" }, "More Action score" + (INTENSITY[s.intensity] ? " \u00b7 " + title(INTENSITY[s.intensity]) : "")),
                    s.levels ? h("span", { className: "ma-label" }, s.levels) : null),
                h("div", { className: "ma-numbers" }, numbers(s.n).map((x, i) => h("div", { key: i, className: "ma-number" },
                    h("span", { className: "ma-number-value" }, String(x[0])), h("span", { className: "ma-label" }, x[1]))))),
            h("div", { className: "ma-end-facts" },
                h("div", { className: "ma-fact" }, h("span", { className: "ma-label" }, "CLOSEST RIVALS"), h("span", { className: "ma-fact-text" }, battleText(s.battle))),
                h("div", { className: "ma-fact" }, h("span", { className: "ma-label" }, "BIGGEST CLIMB"), h("span", { className: "ma-fact-text" }, climbText(s.climb))),
                h("div", { className: "ma-open", onClick: onStory }, h("span", null, "SEE THE RACE STORY"))));
    }

    // The SWOFTY menu's page: this view's race while there is one, else the last one kept.
    function StoryPage(props) {
        const std = props.std;
        const h = std.h;
        const s = current ? current() : unpack(std.option(LAST, ""));
        if (!s)
            return h("div", { className: "ma-page ma-empty" }, "No race yet. The next race or sprint you run is told here, lap by lap.");
        const rows = s.e.slice().reverse().map((x, i) => h("div", { key: i, className: "ma-line" },
            h("span", { className: "ma-line-lap" }, "LAP " + x[0]),
            h("span", { className: "ma-line-tag ma-tag-" + x[1] }, TAGS[x[1]] || ""),
            h("span", { className: "ma-line-text" }, x[2])));
        const sub = [s.laps ? plural(s.laps, "lap", "laps") : "", title(INTENSITY[s.intensity]), title(EDITION[s.edition]), s.live ? "so far" : ""].filter(Boolean).join(" \u00b7 ");
        // the menu's panel is some 50 rem wide and scrolls: the figures on top, the lines under them
        return h("div", { className: "ma-page " + classOf(s.intensity) },
            h("div", { className: "ma-page-top" },
                h("span", { className: "ma-score" }, String(s.score)),
                h("div", { className: "ma-end-word" }, h("span", { className: "ma-word" }, word(s.score)), h("span", { className: "ma-label" }, "Action score, out of 100")),
                h("div", { className: "ma-numbers" }, numbers(s.n).map((x, i) => h("div", { key: i, className: "ma-number" },
                    h("span", { className: "ma-number-value" }, String(x[0])), h("span", { className: "ma-label" }, x[1]))))),
            h("div", { className: "ma-page-facts" },
                h("div", { className: "ma-box" }, h("span", { className: "ma-label" }, "CLOSEST RIVALS"), h("span", { className: "ma-fact-text" }, battleText(s.battle))),
                h("div", { className: "ma-box" }, h("span", { className: "ma-label" }, "BIGGEST CLIMB"), h("span", { className: "ma-fact-text" }, climbText(s.climb))),
                h("div", { className: "ma-box ma-box-last" }, h("span", { className: "ma-label" }, "LEAD CHANGES"), h("span", { className: "ma-fact-text" }, String(s.n.lead)))),
            h("div", { className: "ma-page-title" }, h("span", null, s.race || "The race"), h("span", { className: "ma-label ma-page-sub" }, sub)),
            s.levels ? h("span", { className: "ma-label ma-page-levels" }, s.levels) : null,
            rows.length ? rows : h("div", { className: "ma-line" }, h("span", { className: "ma-line-text ma-quiet" }, "Nothing worth telling yet.")));
    }

    // ---- load ----

    exports.StoryPage = StoryPage;
    exports.parts = { director, camera, story, scoreOf, word, pack, unpack, EndPanel, setClock: (fn) => { now_ = fn; } }; // for the tests

    exports.load = function (std) {
        const built = builtOptions(std);
        const pick = (key) => (built && key in built ? built[key] : std.option(key, null));
        const intensityKey = pick("intensity");
        const intensity = INTENSITY[intensityKey] || null;
        const edition = Object.prototype.hasOwnProperty.call(EDITION, pick("edition")) ? EDITION[pick("edition")] : null;
        // Custom: the three blocks' levels, read like the intensity. One missing or unknown falls back to REALISTIC,
        // as the manifest default does.
        const level = (key) => LEVELS[pick(key)] || LEVELS.realistic;
        const levels = intensityKey === "custom"
            ? "RACE " + level("race_level") + " \u00b7 STRATEGY " + level("strategy_level") + " \u00b7 TYRES " + level("tyres_level")
            : null;
        const tone = intensity ? "ma-" + intensityKey : "ma-unknown";
        std.css("main.css");
        const h = std.h;
        const on = (key) => std.option(key, true) !== false; // read when it matters: they change in the SWOFTY menu

        // ---- the badge ----
        const badge = shown(std, BADGE_MS);
        const start = (kind) => {
            if (std.option("badge_sessions", "all") !== "race" || RACES[kind])
                badge.show();
        };
        const Badge = () => {
            if (!badge.phase || !on("race_badge") || !intensity || edition === null)
                return null;
            const line = [
                h("span", { key: "name", className: "ma-badge-name" }, "MORE ACTION"),
                h("span", { key: "intensity", className: "ma-badge-intensity" }, intensity),
                edition ? h("span", { key: "edition", className: "ma-badge-edition" }, edition) : null];
            return h("div", { className: "ma-badge " + tone + " " + badge.fade() + (levels ? " ma-stack" : "") },
                h("div", { className: "ma-row" }, line),
                levels ? h("span", { className: "ma-badge-levels" }, levels) : null);
        };
        std.ui.mount("raceweekend.top", Badge, {}, { live: true });

        // ---- the race ----
        const race = std.race;
        const brain = director();
        const cam = race && typeof race.follow === "function" ? camera(race, (t) => std.log.info(t)) : null;
        const panel = shown(std, PANEL_MS);
        let tale = null;      // the race under way
        let whole = false;    // this view saw all of it: a save loaded mid-race, or laps simulated away, leave half a story
        let told = null;      // how it ended
        let live = false;     // a race or sprint is on
        let flagged = false;  // the chequered flag is out
        let clock = null;     // the race's clock at the last look
        let lapSeen = null;   // and its lap
        let grid = [];        // the cars at the last look: Std empties its list when the weekend is left
        let looseUntil = 0;   // the game is placing the camera until then
        let places = new Map(); // carId -> its place a moment ago, for a car that retires

        const lapNow = () => (race && race.session && num(race.session.lap)) || 1;
        const carsNow = () => (race && race.cars) || [];
        const by = (id) => (race && race.car ? race.car(id) : null);

        const seconds = () => (race && race.session && num(race.session.raceTime) !== null ? race.session.raceTime : now_() / 1000);

        const begin = (kind, fromStart, again) => {
            brain.reset();
            panel.hide();
            places = new Map();
            live = !!RACES[kind];
            told = null;
            flagged = false;
            clock = null;
            lapSeen = null;
            grid = [];
            looseUntil = now_() + 5000;
            whole = live && fromStart;
            tale = live ? story({ race: race && race.session ? race.session.raceName || race.session.trackName || "" : "", kind, intensity: intensity ? intensityKey : null, edition: pick("edition"), levels }) : null;
            current = whole ? () => (tale && !tale.done ? Object.assign(tale.sum(carsNow()), { live: true }) : told) : null;
            if (cam)
                cam.set(live && (again ? cam.auto : std.option("auto_camera", false) === true));
        };
        const finish = (final) => {
            if (!tale || !whole)
                return;
            const cars = carsNow().length ? carsNow() : grid;
            if (!panel.phase && !told && on("race_summary"))
                panel.show();
            told = final ? tale.finish(cars, lapNow(), flagged) : tale.sum(cars);
            if (!final)
                return;
            const text = pack(told);
            if (text && std.setOption)
                std.setOption(LAST, text);
            const n = told.n;
            std.log.info("race over: score " + told.score + " (" + [n.overtakes + " overtakes", n.lead + " lead changes", n.battle + " battle laps", n.sc + " SC", n.vsc + " VSC", n.red + " red", n.dnf + " DNF", "climb " + n.climb, n.laps + " laps"].join(", ") + "), " + intensityKey);
        };

        std.events.on("session:start", (e) => {
            const kind = e && e.kind;
            start(kind);
            begin(kind, true);
        });
        // A save loaded with a session already running sends no session:start for it.
        const running = race && race.session;
        if (running && running.inSession === true) {
            start(running.kind);
            begin(running.kind, false);
        }
        std.events.on("session:end", () => {
            // left before the end (the main menu, a race simulated from half way): no story, and the last one stays
            const s = race && race.session;
            const near = !s || !num(s.totalLaps) || (num(s.lap) || 0) >= 0.9 * s.totalLaps;
            if (tale && !tale.done) {
                if (whole && (flagged || (near && carsNow().length)))
                    finish(true);
                else
                    current = tale = null;
            }
            live = false;
            brain.reset();
            if (cam)
                cam.set(false);
        });
        std.events.on("flag", (e) => {
            const name = e && e.name;
            if (tale && !tale.done)
                tale.flag(name, lapNow());
            if (name === "chequered" && live) {
                flagged = true;
                finish(false);
            }
        });
        std.events.on("overtake", (e) => {
            if (!live)
                return;
            const car = by(e && e.carId);
            if (tale)
                tale.overtake(car, by(e && e.passedCarId), e && e.position, seconds());
            // the first lap's places are the start's
            if (car && lapNow() >= 2 && !(race.session.safetyCar || race.session.vsc))
                brain.pass(car.carId, lapNow(), Math.max(places.get(car.carId) || 0, car.position + 1));
        });
        std.events.on("retirement", (e) => {
            const car = by(e && e.carId);
            const place = car ? places.get(car.carId) || car.position : null;
            const lap = (e && num(e.lap)) || lapNow();
            if (tale)
                tale.out(car || (e ? { carId: e.carId === undefined ? e.driverId : e.carId, driverId: e.driverId } : null), place, lap);
            if (live && car)
                brain.out(car, place, lap, now_());
        });
        std.events.on("fastest-lap", (e) => {
            // a car's lap is the one it is on: the one it has just done is the one before
            if (tale && e)
                tale.fastest(by(e.carId), e.time, num(e.lap) !== null ? Math.max(1, e.lap - 1) : null);
        });
        std.events.on("lap", (e) => {
            if (!live || !e)
                return;
            const cars = carsNow();
            brain.lap(cars, e.carId);
            if (tale)
                tale.lap(cars, e.carId, (num(e.lap) || lapNow() + 1) - 1, race.session.safetyCar || race.session.vsc || race.session.redFlag);
        });

        if (cam) {
            const still = () => {
                const s = race.session;
                return s.paused || s.redFlag || !!(std.screen && std.screen.covered) || overlaid(std) || s.state === "waiting-for-lights";
            };
            std.events.on("poll", () => {
                if (!live)
                    return;
                const s = race.session;
                const cars = carsNow();
                const now = now_();
                // the race's clock goes back: it was started again
                if (num(s.raceTime) !== null) {
                    if (clock !== null && s.raceTime < clock - 5 && !flagged)
                        begin(s.kind, s.raceTime < 60, true);
                    clock = s.raceTime;
                }
                // laps simulated away: what happened in them is not known
                const lap = num(s.lap);
                if (lap !== null && lapSeen !== null && lap > lapSeen + 1 && whole && !flagged) {
                    whole = false;
                    current = null;
                }
                lapSeen = lap;
                if (cars.length)
                    grid = cars;
                if (s.state === "waiting-for-lights" || s.state === "inactive" || s.redFlag || (num(s.raceTime) !== null && s.raceTime < 3))
                    looseUntil = now + 5000;
                if (tale && !tale.done) {
                    const change = tale.look(s, cars, num(s.raceTime) !== null ? s.raceTime : now / 1000);
                    if (change)
                        brain.leader(change.car, change.passed, lapNow(), now);
                }
                const card = brain.look(s, cars, now);
                if (card && card.type === "climb" && tale)
                    tale.climb(card.cars[0], card.text, lapNow());
                for (const c of cars)
                    if (racing(c))
                        places.set(c.carId, c.position);
                cam.look(card, now, still(), now < looseUntil);
            });
            const show = () => (live && on("action_card") && brain.card() && !(std.screen && std.screen.covered) && !overlaid(std) ? brain.card() : null);
            // the option changed in the SWOFTY menu during a race acts at once: with a pad, it is the way to AUTO
            std.events.on("option", (e) => {
                if (live && e && std.addon && e.addon === std.addon.id && e.key === "auto_camera")
                    cam.set(e.value === true);
            });
            std.ui.mount("weekend.bottom", Card, {
                card: show, camera: cam, tone,
                onWatch: () => cam.watch(brain.card(), now_()),
                onAuto: () => cam.set(!cam.auto),
            }, { live: true });
        }

        // ---- the end ----
        const End = () => {
            if (!panel.phase || !told || !on("race_summary") || (std.screen && std.screen.covered) || overlaid(std))
                return null;
            const s = tale && !tale.done ? tale.sum(carsNow()) : told; // the last cars are still coming in
            return EndPanel(h, s, panel.fade(), () => { panel.hide(); if (std.menu) std.menu.open("story"); });
        };
        std.ui.mount("raceweekend.top", End, {}, { live: true });
    };
});
