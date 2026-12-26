// A made-up race for the tests: cars with a pace of their own, stops, safety cars, failures and a camera, stepped as the
// game steps (Swofty Std looks four times a second, `speed` times faster in race time). It gives the std the addon sees,
// with the events Swofty Std sends for what changed between two looks.
"use strict";
const { fakeStd } = require("./fakes");

const CODES = ["VER", "NOR", "LEC", "PIA", "RUS", "HAM", "SAI", "ALO", "GAS", "TSU", "ALB", "HUL", "OCO", "STR", "PER", "MAG", "BOT", "ZHO", "RIC", "SAR", "BEA", "LAW", "COL", "DOO", "BOR", "HAD"];

function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

// o: seed, laps, cars, speed (1 to 16), noise, incidents (chances a lap), player ([driver indexes]), options, kind
function makeRace(o) {
    const r = rng(o.seed || 1);
    const laps = o.laps || 20;
    const lapSeconds = o.lapSeconds || 90;
    const n = o.cars || 20;
    const std = fakeStd(o.options || {});
    const cars = [];
    for (let i = 0; i < n; i++)
        cars.push({ carId: i, driverId: 100 + i, code: CODES[i], start: i + 1, pace: 1 + (o.even ? 0 : i * 0.0009) + r() * 0.002, dist: -i * 0.0022, stop: Math.floor(laps * (0.35 + r() * 0.3)), stopped: 0, pit: 0, dnf: false, finished: 0, lap: 0 });
    const sim = {
        std, cars, time: 0, wall: 0, state: "active", sc: 0, vsc: 0, red: 0, focus: 100, follows: [], deaf: false, paused: false, covered: false,
        flag: "none", done: false, log: [], order: [], sent: null,
        session: { inSession: false, focusedCar: null },
    };
    const kind = o.kind || "race";
    let view = [];
    const read = () => {
        const list = cars.slice().sort((a, b) => (a.finished || 1e9) - (b.finished || 1e9) || (a.dnf - b.dnf) || b.dist - a.dist);
        const lead = list[0];
        const out = list.map((c, i) => ({
            carId: c.carId, driverId: c.driverId, teamId: 1 + (c.carId >> 1), driver: { code: c.code, lastName: c.code }, team: { colour: "var(--team" + (1 + (c.carId >> 1)) + ")" },
            position: i + 1, startPosition: c.start, lap: c.lap + 1, // the lap it is on, as the game counts them
            lapsBehind: Math.max(0, Math.floor(lead.dist - c.dist)),
            gap: c.finished ? c.finished - lead.finished : (lead.dist - c.dist) * lapSeconds, interval: null,
            status: c.dnf ? "dnf" : c.finished ? "finished" : "running", finished: !!c.finished, inPit: c.pit > 0, inGarage: false, isPlayer: (o.player || []).includes(c.carId),
        }));
        out.forEach((c, i) => { const a = out[i - 1]; if (a && !c.lapsBehind && !a.lapsBehind) c.interval = c.gap - a.gap; });
        return out;
    };
    const session = () => ({
        inSession: true, inWeekend: true, kind, state: sim.state, lap: Math.min(laps, Math.max(1, Math.floor(Math.max(...cars.map((c) => c.dist))) + 1)), totalLaps: laps, raceTime: sim.time,
        paused: sim.paused, safetyCar: sim.sc > 0, vsc: sim.vsc > 0, redFlag: sim.red > 0, focusedCar: sim.focus, raceName: "Test Grand Prix", trackName: "Test",
    });
    std.race = {
        get session() { return sim.session; },
        get cars() { return view.slice(); },
        car: (id) => view.find((c) => c.carId === id) || null,
        carOfDriver: (id) => view.find((c) => c.driverId === id) || null,
        follow: (id) => { sim.follows.push({ id, wall: sim.wall }); if (!sim.deaf) sim.sent = { id, at: sim.wall + 250 }; return true; },
    };
    std.screen = { get covered() { return sim.covered; } };
    std.menu = { isOpen: false, opened: [], open: (p) => std.menu.opened.push(p) };
    std.setOption = (k, v) => { std.options[k] = v; };
    const say = (name) => { const previous = sim.flag; sim.flag = name; std.events.emit("flag", { name, previous }); };
    sim.say = say;

    sim.begin = () => { view = read(); sim.session = session(); std.events.emit("session:start", { kind, name: "Race" }); };
    // one look: 250 ms of wall clock
    sim.step = () => {
        const speed = typeof o.speed === "function" ? o.speed(sim) : o.speed || 1;
        const dt = sim.paused || sim.red > 0 ? 0 : 0.25 * speed;
        sim.wall += 250;
        sim.time += dt;
        const chance = (perLap) => r() < perLap * dt / lapSeconds;
        for (const c of cars) {
            if (c.dnf || c.finished)
                continue;
            if (c.pit > 0) {
                c.pit -= dt;
                c.dist += 0.25 * dt / lapSeconds;
                continue;
            }
            const slow = sim.sc > 0 ? 1.6 : sim.vsc > 0 ? 1.4 : 1;
            c.dist += dt / (lapSeconds * c.pace * slow * (1 + (r() - 0.5) * (o.noise || 0.04)));
            const lap = Math.floor(c.dist);
            if (!c.stopped && lap >= c.stop && laps > 8) {
                c.stopped = 1;
                c.pit = 24;
            }
            if (chance((o.incidents || 0.0015) * (sim.time < 10 ? 0 : 1)))
                c.dnf = true;
        }
        // behind the safety car they bunch up
        if (sim.sc > 0) {
            const run = cars.filter((c) => !c.dnf && !c.finished && c.pit <= 0).sort((a, b) => b.dist - a.dist);
            run.forEach((c, i) => { if (i && run[i - 1].dist - c.dist > 0.004) c.dist += Math.min(0.004, (run[i - 1].dist - c.dist - 0.004) * 0.05 * speed); });
        }
        for (const k of ["sc", "vsc", "red"])
            if (sim[k] > 0 && (sim[k] -= k === "red" ? 0.25 : dt) <= 0) {
                sim[k] = 0;
                if (k !== "red")
                    say(k === "sc" ? "safety-car-ended" : "vsc-ended");
            }
        const lead = cars.filter((c) => !c.dnf).sort((a, b) => b.dist - a.dist)[0];
        for (const c of cars)
            if (!c.dnf && !c.finished && (c.dist >= laps || (sim.state !== "active" && Math.floor(c.dist) > c.lap)))
                c.finished = sim.time + (laps - c.dist) * lapSeconds * (c.dist < laps ? 1 : 1) + 0.0001 * c.carId;
        const before = view;
        view = read();
        sim.session = session();
        const was = new Map(before.map((c) => [c.carId, c]));
        const track = (c) => c && !c.inPit && !c.finished && c.status === "running";
        for (const c of view) {
            const p = was.get(c.carId);
            const mine = cars.find((x) => x.carId === c.carId);
            const lap = Math.floor(Math.max(0, mine.dist));
            if (lap > mine.lap) {
                mine.lap = lap;
                c.lap = lap + 1;
                std.events.emit("lap", { carId: c.carId, driverId: c.driverId, lap: lap + 1, position: c.position });
            }
            if (c.status === "dnf" && p.status !== "dnf") {
                sim.log.push({ wall: sim.wall, out: c.carId });
                std.events.emit("retirement", { carId: c.carId, driverId: c.driverId, lap: lap + 1 });
                if (!sim.sc && !sim.vsc && sim.state === "active" && r() < (o.scChance === undefined ? 0.5 : o.scChance)) {
                    if (r() < 0.6) { sim.sc = 3.5 * lapSeconds; say("safety-car"); } else { sim.vsc = 1.2 * lapSeconds; say("vsc"); }
                }
            }
            if (c.position < p.position && track(c) && track(p))
                for (const q of view)
                    if (track(q) && track(was.get(q.carId)) && q.position > c.position && was.get(q.carId).position < p.position)
                        std.events.emit("overtake", { carId: c.carId, driverId: c.driverId, position: c.position, passedCarId: q.carId, passedDriverId: q.driverId });
        }
        if (sim.sent && sim.wall >= sim.sent.at) {
            sim.focus = 100 + sim.sent.id;
            sim.sent = null;
        }
        if (sim.state === "active" && lead && lead.dist >= laps) {
            sim.state = "chequered";
            sim.session = session();
            say("chequered");
        }
        if (sim.state === "chequered" && cars.every((c) => c.dnf || c.finished))
            sim.state = "finished";
        sim.session = session();
        if (o.on)
            o.on(sim);
        std.events.emit("poll", { time: sim.wall });
    };
    sim.end = () => { sim.session = Object.assign({}, sim.session, { inSession: false }); std.events.emit("session:end", { kind }); };
    sim.run = (until) => {
        for (let i = 0; i < 400000 && !(until && until(sim)) && sim.state !== "finished"; i++)
            sim.step();
        return sim;
    };
    sim.view = () => view;
    return sim;
}

module.exports = { makeRace, CODES };
