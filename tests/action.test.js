"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadAmd } = require("./amd");
const { render, expand, classes } = require("./fakes");
const { makeRace } = require("./sim");

const MAIN = path.join(__dirname, "..", "ui", "swofty", "addons", "alexs.f1m-more-action", "main.js");

function start(o) {
    const main = loadAmd(MAIN);
    const sim = makeRace(o);
    main.parts.setClock(() => sim.wall);
    main.load(sim.std);
    sim.begin();
    sim.main = main;
    sim.card = () => { const m = sim.std.mounts.find((x) => x.area === "weekend.bottom"); return m.props.card(); };
    sim.props = () => sim.std.mounts.find((x) => x.area === "weekend.bottom").props;
    sim.drawn = () => { const m = sim.std.mounts.find((x) => x.area === "weekend.bottom"); return expand(sim.std.h(m.comp, Object.assign({ std: sim.std }, m.props))); };
    return sim;
}

// one car drawn by hand
const car = (id, position, interval, more) => Object.assign({ carId: id, driverId: 100 + id, position, interval, gap: 0, status: "running", finished: false, inPit: false, inGarage: false, lapsBehind: 0, startPosition: position, driver: { code: "C" + id }, team: null, isPlayer: false }, more || {});
const session = (more) => Object.assign({ raceTime: 0, lap: 10, totalLaps: 50, state: "active", safetyCar: false, vsc: false, redFlag: false, paused: false, focusedCar: null }, more || {});
const parts = () => loadAmd(MAIN).parts;

function hold(brain, cars, seconds, from, more) { // looks at the same picture for a while
    let card = null;
    for (let t = 0; t <= seconds; t += 0.25)
        card = brain.look(session(Object.assign({ raceTime: from + t }, more || {})), cars, (from + t) * 1000);
    return card;
}

test("una pelea: hace falta que dure, y dice por qué puesto es", () => {
    const b = parts().director();
    const cars = [car(1, 1, null), car(2, 2, 5), car(3, 3, 0.6), car(4, 4, 0.4), car(5, 5, 3)];
    assert.equal(hold(b, cars, 5, 100), null, "cinco segundos no son una pelea");
    const card = hold(b, cars, 6, 105.25);
    assert.equal(card.type, "battle");
    assert.deepEqual(card.ids, [2, 3, 4]);
    assert.equal(card.text, "3 cars for P2");
    assert.equal(card.target, 4, "el que ataca más cerca");
});

test("tu coche manda en la cámara, y la pelea por el liderato se llama así", () => {
    const b = parts().director();
    const card = hold(b, [car(1, 1, null, { isPlayer: true }), car(2, 2, 0.5)], 12, 100);
    assert.equal(card.text, "for the lead");
    assert.equal(card.target, 1);
});

test("un tren largo: como mucho cuatro coches", () => {
    const b = parts().director();
    const cars = [];
    for (let i = 1; i <= 12; i++)
        cars.push(car(i, i, i === 1 ? null : i > 7 ? 0.2 : 0.9));
    const card = hold(b, cars, 12, 100);
    assert.equal(card.cars.length, 4);
    assert.equal(card.gaps.length, 3);
    assert.ok(card.ids.every((id) => id >= 7), "los más juntos: " + card.ids);
    assert.match(card.text, /^12 cars for P/);
});

test("primera vuelta, coche de seguridad y justo después: no hay peleas", () => {
    for (const more of [{ lap: 1 }, { safetyCar: true }, { vsc: true }, { redFlag: true }]) {
        const b = parts().director();
        assert.equal(hold(b, [car(1, 1, null), car(2, 2, 0.3)], 20, 100, more), null, JSON.stringify(more));
    }
    const b = parts().director();
    hold(b, [car(1, 1, null), car(2, 2, 0.3)], 20, 100, { safetyCar: true });
    assert.equal(hold(b, [car(1, 1, null), car(2, 2, 0.3)], 30, 120.25), null, "aún van en fila");
    assert.equal(hold(b, [car(1, 1, null), car(2, 2, 0.3)], 30, 150.5).type, "battle");
});

test("en boxes, retirado o acabado no pelea", () => {
    for (const more of [{ inPit: true }, { status: "dnf" }, { finished: true }, { interval: null }]) {
        const b = parts().director();
        assert.equal(hold(b, [car(1, 1, null), car(2, 2, 0.3, more)], 20, 100), null, JSON.stringify(more));
    }
});

test("una caza: recorta de verdad y al mismo coche", () => {
    const b = parts().director();
    for (const gap of [3.6, 3.0, 2.3])
        b.lap([car(1, 1, null), car(2, 2, gap)], 2);
    const card = hold(b, [car(1, 1, null), car(2, 2, 2.3)], 1, 100);
    assert.equal(card.type, "hunt");
    assert.equal(card.text, "0.7 s a lap faster");
    assert.equal(card.target, 2);
    const c = parts().director();
    for (const [ahead, gap] of [[1, 3.6], [3, 3.0], [1, 2.3]])
        c.lap([car(ahead, 1, null), car(2, 2, gap)], 2);
    assert.equal(hold(c, [car(1, 1, null), car(2, 2, 2.3)], 1, 100), null, "el de delante cambió");
});

test("una remontada: cuatro puestos en pista en cuatro vueltas", () => {
    const b = parts().director();
    for (const [lap, was] of [[7, 13], [8, 12], [9, 11]])
        b.pass(5, lap, was);
    const at = (p) => [car(1, 1, null), car(5, p, 6, { startPosition: 17 })];
    const cars = at(9);
    assert.equal(hold(b, at(10), 1, 100), null);
    b.pass(5, 10, 10);
    const card = hold(b, cars, 1, 102);
    assert.equal(card.type, "climb");
    assert.equal(card.text, "4 places in 4 laps");
    assert.equal(card.note, "started P17");
    assert.equal(hold(b, cars, 5, 104, { lap: 12 }), null, "ya pasó");
});

test("dos coches que se cambian el puesto sin parar no remontan, ni son un adelantamiento cada vez", () => {
    const b = parts().director();
    for (let i = 0; i < 8; i++)
        b.pass(i % 2 ? 2 : 3, 10, 3);
    const card = hold(b, [car(1, 1, null), car(3, 2, 20), car(2, 3, 5)], 1, 100);
    assert.equal(card, null);
    const s = parts().story({});
    for (let i = 0; i < 8; i++)
        s.overtake(car(2, 2), car(3, 3), 2, 100 + i * 4);
    assert.equal(s.n.overtakes, 1);
    s.overtake(car(2, 2), car(3, 3), 2, 200);
    assert.equal(s.n.overtakes, 2);
});

test("un adelantamiento no apaga la pelea", () => {
    const b = parts().director();
    hold(b, [car(1, 1, null), car(2, 2, 0.4)], 20, 100);
    const card = b.look(session({ raceTime: 120.25 }), [car(2, 1, null), car(1, 2, 0.2)], 120250);
    assert.equal(card.type, "battle");
    assert.equal(card.cars[0].carId, 2);
});

test("dos doblados que pelean entre ellos también cuentan", () => {
    const b = parts().director();
    const cars = [car(1, 1, null), car(7, 7, null, { gap: 95, lapsBehind: 1 }), car(8, 8, null, { gap: 95.4, lapsBehind: 1 })];
    assert.equal(hold(b, cars, 12, 100).text, "for P7");
});

test("el coche de seguridad junta la fila: eso no es una caza", () => {
    const b = parts().director();
    const at = (g) => [car(1, 1, null), car(2, 2, g)];
    hold(b, at(12), 1, 100);
    for (const g of [12, 6, 1.4]) {
        hold(b, at(g), 1, 101, { safetyCar: true });
        b.lap(at(g), 2);
    }
    for (let i = 0; i < 3; i++)
        b.lap(at(1.4), 2);
    assert.equal(hold(b, at(1.4), 60, 103), null);
});

test("un choque múltiple: cada abandono tiene su momento, y luego el líder nuevo", () => {
    const b = parts().director();
    const cars = [car(1, 1, null), car(2, 2, 9)];
    hold(b, cars, 1, 100);
    for (const id of [5, 6, 7])
        b.out(car(id, 20, null, { status: "dnf" }), id, 10, 101000);
    b.leader(cars[0], null, 10, 101500);
    const seen = {};
    for (let t = 101.5; t < 140; t += 0.25) {
        const c = b.look(session({ raceTime: t }), cars, t * 1000);
        if (c)
            seen[c.type + c.ids[0]] = (seen[c.type + c.ids[0]] || 0) + 0.25;
    }
    assert.deepEqual(Object.keys(seen), ["out5", "out6", "out7", "leader1"]);
    assert.ok(Object.values(seen).every((s) => s >= 5), JSON.stringify(seen));
});

test("un abandono sale al momento, sin cámara, y se va a los doce segundos", () => {
    const b = parts().director();
    const cars = [car(1, 1, null), car(2, 2, 0.5), car(3, 3, 9)];
    hold(b, cars, 12, 100);
    b.out(car(3, 20, null, { status: "dnf" }), 3, 10, 113000);
    const card = b.look(session({ raceTime: 113 }), cars, 113000);
    assert.equal(card.type, "out");
    assert.equal(card.cars[0].position, 3, "el puesto que llevaba");
    assert.equal(card.target, null);
    assert.equal(hold(b, cars, 1, 123.5).type, "out");
    assert.equal(hold(b, cars, 1, 126).type, "battle");
});

test("no salta de una pelea a otra parecida", () => {
    const b = parts().director();
    const at = (x, y) => [car(1, 4, null), car(2, 5, x), car(3, 6, 5), car(4, 7, y)];
    let changes = 0, was = null;
    for (let t = 0; t < 120; t += 0.25) {
        const w = Math.sin(t) * 0.35;
        const card = b.look(session({ raceTime: 100 + t }), at(0.5 + w, 0.5 - w), 100000 + t * 1000);
        const key = card ? card.ids.join() : "";
        changes += was !== null && key !== was;
        was = key;
    }
    assert.ok(changes <= 3, "cambios en dos minutos: " + changes);
});

test("la nota: de 0 a 100, sube con cada cosa y no castiga una carrera corta", () => {
    const { scoreOf, word } = parts();
    const none = { sc: 0, vsc: 0, red: 0, dnf: 0, overtakes: 0, lead: 0, battle: 0, climb: 0, laps: 57 };
    assert.equal(scoreOf(none), 0);
    for (const k of ["sc", "vsc", "red", "dnf", "overtakes", "lead", "battle", "climb"])
        assert.ok(scoreOf(Object.assign({}, none, { [k]: 9 })) > 0, k);
    assert.equal(scoreOf({ sc: 99, vsc: 99, red: 99, dnf: 99, overtakes: 999, lead: 99, battle: 9999, climb: 99, laps: 57 }), 100);
    const long = scoreOf(Object.assign({}, none, { overtakes: 40, battle: 57 }));
    const short = scoreOf(Object.assign({}, none, { overtakes: 14, battle: 20, laps: 20 }));
    assert.ok(Math.abs(long - short) <= 2, long + " " + short);
    assert.equal(scoreOf(Object.assign({}, none, { laps: 0 })), 0);
    assert.deepEqual([0, 30, 50, 70, 85].map(word), ["QUIET", "STEADY", "LIVELY", "THRILLING", "UNFORGETTABLE"]);
});

test("carreras enteras: la tarjeta aguanta, los números cuadran y la historia se cuenta sola", () => {
    for (let seed = 1; seed <= 24; seed++) {
        const speed = [1, 4, 8, 16][seed % 4];
        const count = { overtake: 0, retirement: 0, sc: 0, vsc: 0 };
        let card = null, at = 0, short = 0, cards = 0;
        const sim = start({ seed, laps: speed === 1 ? 12 : 30, speed, cars: [20, 22, 26][seed % 3], player: [4, 5], incidents: 0.004, on: (s) => {
            const c = s.card ? s.card() : null;
            const same = c && card && c.type === card.type && c.ids.some((id) => card.ids.includes(id));
            if (!same && (c || card)) {
                const news = (x) => x && (x.type === "out" || x.type === "leader");
                if (card && !news(card) && !news(c) && !s.sc && !s.vsc && s.state === "active" && s.wall - at < 3000 && card.ids.every((id) => s.view().find((x) => x.carId === id && !x.inPit && x.status === "running")))
                    short++;
                cards++;
                at = s.wall;
            }
            card = c;
            if (c) {
                assert.ok(c.cars.length >= 1 && c.cars.length <= 4 && c.gaps.length === (c.type === "battle" || c.type === "hunt" ? c.cars.length - 1 : 0), JSON.stringify(c));
                assert.ok(c.cars.every((x) => x.position >= 1 && x.code));
                assert.ok(c.gaps.every((g) => g >= 0 && isFinite(g)));
            }
        } });
        sim.std.events.on("overtake", () => count.overtake++);
        sim.std.events.on("retirement", () => count.retirement++);
        sim.std.events.on("flag", (e) => { if (e.name === "safety-car") count.sc++; if (e.name === "vsc") count.vsc++; });
        sim.run();
        sim.end();
        const s = sim.main.parts.unpack(sim.std.options.last_story);
        assert.ok(s, "seed " + seed + ": la historia se guarda");
        assert.ok(cards > 3, "seed " + seed + ": hubo tarjetas");
        assert.equal(short, 0, `seed ${seed}: tarjetas de menos de tres segundos: ${short} de ${cards}`);
        assert.equal(s.n.sc, count.sc);
        assert.equal(s.n.vsc, count.vsc);
        assert.equal(s.n.dnf, count.retirement);
        assert.ok(s.n.overtakes <= count.overtake && s.n.overtakes > 0);
        assert.ok(s.e.every((x) => x[0] <= s.laps), "ninguna vuelta de más");
        assert.ok(s.score >= 0 && s.score <= 100);
        assert.ok(s.e.every((x, i) => !i || x[0] >= s.e[i - 1][0]), "por vueltas");
        assert.match(s.e.at(-1)[2], / wins/);
        assert.ok(!s.e.some((x) => /undefined|NaN|null|\?/.test(x[2])), JSON.stringify(s.e));
        const winner = sim.view()[0].driver.code;
        assert.ok(s.e.at(-1)[2].startsWith(winner), "gana quien gana");
        assert.equal(sim.std.options.last_story.length <= 7000, true);
    }
});

test("AUTO: sigue la acción, con planos de diez segundos, y no se mueve parado", () => {
    const sim = start({ seed: 5, laps: 20, speed: 2, player: [3], incidents: 0.004, options: { auto_camera: true } });
    sim.run((s) => s.time > 700);
    assert.ok(sim.follows.length >= 3, "se movió " + sim.follows.length);
    for (let i = 1; i < sim.follows.length; i++)
        assert.ok(sim.follows[i].wall - sim.follows[i - 1].wall >= 10000, "plano corto");
    assert.equal(sim.props().camera.auto, true, "sigue encendido");
    const n = sim.follows.length;
    sim.paused = true;
    for (let i = 0; i < 200; i++) sim.step();
    assert.equal(sim.follows.length, n, "en pausa");
    sim.paused = false;
    sim.covered = true;
    for (let i = 0; i < 200; i++) sim.step();
    assert.equal(sim.follows.length, n, "con una pantalla encima");
    assert.equal(sim.drawn(), null, "y sin tarjeta");
});

test("AUTO: si el jugador mueve la cámara, se apaga y no vuelve", () => {
    const sim = start({ seed: 5, laps: 20, speed: 2, options: { auto_camera: true } });
    sim.run((s) => s.follows.length > 1 && s.wall - s.follows.at(-1).wall > 2000);
    sim.focus = 100 + ((sim.focus - 100 + 7) % 20);
    const n = sim.follows.length;
    sim.step();
    assert.equal(sim.props().camera.auto, false);
    sim.run((s) => s.time > 1200);
    assert.equal(sim.follows.length, n);
});

test("AUTO: si el coche que seguía abandona y el juego cambia de coche, sigue encendido", () => {
    const sim = start({ seed: 5, laps: 20, speed: 2, options: { auto_camera: true }, scChance: 0 });
    sim.run((s) => s.follows.length > 0 && s.wall - s.follows.at(-1).wall > 2000);
    sim.cars.find((c) => c.driverId === sim.focus).dnf = true;
    sim.step();
    sim.focus = 100;
    sim.step();
    assert.equal(sim.props().camera.auto, true);
});

test("AUTO: el juego coloca la cámara en la parrilla y sigue encendido; y tarde, pero llega", () => {
    const sim = start({ seed: 5, laps: 20, speed: 2, options: { auto_camera: true } });
    sim.focus = 106;
    sim.state = "waiting-for-lights";
    for (let i = 0; i < 10; i++) sim.step();
    sim.focus = 100;
    for (let i = 0; i < 10; i++) sim.step();
    sim.state = "active";
    assert.equal(sim.props().camera.auto, true, "la parrilla");
    sim.run((s) => s.follows.length > 0);
    const to = sim.follows[0].id;
    sim.sent = { id: to, at: sim.wall + 4000 };
    for (let i = 0; i < 30; i++) sim.step();
    assert.equal(sim.props().camera.auto, true, "tarde");
});

test("AUTO: mucho después de un abandono, mover la cámara vuelve a ser cosa del jugador", () => {
    const sim = start({ seed: 5, laps: 20, speed: 2, options: { auto_camera: true }, scChance: 0, incidents: 0.00001 });
    sim.run((s) => s.follows.length > 0 && s.wall - s.follows.at(-1).wall > 2000);
    const cam = sim.props().camera;
    sim.std.race.follow = () => false;
    sim.cars.find((c) => c.driverId === sim.focus).dnf = true;
    for (let i = 0; i < 80; i++) sim.step();
    assert.equal(cam.auto, true);
    sim.focus = 100 + ((sim.focus - 100 + 3) % 20);
    sim.step();
    assert.equal(cam.auto, false);
});

test("el ajuste cambiado en carrera enciende y apaga AUTO", () => {
    const sim = start({ seed: 5, laps: 20, speed: 2 });
    sim.std.addon = { id: "alexs.f1m-more-action" };
    sim.run((s) => s.time > 100);
    sim.std.events.emit("option", { addon: "alexs.f1m-more-action", key: "auto_camera", value: true });
    assert.equal(sim.props().camera.auto, true);
    sim.std.events.emit("option", { addon: "otro", key: "auto_camera", value: false });
    assert.equal(sim.props().camera.auto, true);
    sim.std.events.emit("option", { addon: "alexs.f1m-more-action", key: "auto_camera", value: false });
    assert.equal(sim.props().camera.auto, false);
});

test("con un menú, una pregunta de radio o HIDE UI encima, ni tarjeta ni cámara", () => {
    const sim = start({ seed: 5, laps: 20, speed: 2, options: { auto_camera: true } });
    sim.run((s) => s.drawn());
    sim.std.menu.isOpen = true;
    assert.equal(sim.drawn(), null);
    sim.std.menu.isOpen = false;
    assert.ok(sim.drawn());
    for (const on of ["OptionsMenu_root", "Settings_root", "RaceView_commBackground", "hideUI"]) {
        globalThis.document = { querySelector: (q) => (q.includes(on) ? {} : null) };
        const n = sim.follows.length;
        for (let i = 0; i < 100; i++) sim.step();
        assert.equal(sim.drawn(), null, on);
        assert.equal(sim.follows.length, n, on);
    }
    delete globalThis.document;
});

test("AUTO: si la cámara no contesta, se rinde", () => {
    const sim = start({ seed: 5, laps: 20, speed: 2, options: { auto_camera: true } });
    sim.deaf = true;
    sim.run((s) => s.time > 900);
    assert.equal(sim.props().camera.auto, false);
    assert.equal(sim.follows.length, 3);
});

test("AUTO apagado de fábrica; WATCH mueve la cámara una vez y la tarjeta dice que ya está", () => {
    const sim = start({ seed: 5, laps: 20, speed: 2 });
    sim.run((s) => s.card() && s.card().type === "battle" && !s.card().cars.some((c) => c.driverId === s.focus));
    assert.equal(sim.follows.length, 0);
    const text = (n) => (typeof n === "string" ? n : (n.children || []).map(text).join(" "));
    assert.match(text(sim.drawn()), /BATTLE.*AUTO.*WATCH/s);
    sim.props().onWatch();
    assert.equal(sim.follows.length, 1);
    sim.step();
    sim.step();
    assert.match(text(sim.drawn()), /ON IT/);
    sim.props().onAuto();
    assert.match(text(sim.drawn()), /AUTO ON/);
    sim.props().onAuto();
    assert.doesNotMatch(text(sim.drawn()), /AUTO ON/);
});

test("tarjeta apagada: no sale, y la historia sigue", () => {
    const sim = start({ seed: 3, laps: 10, speed: 8, options: { action_card: false } });
    sim.run((s) => { assert.equal(s.drawn(), null); return s.time > 400; });
    sim.run();
    sim.end();
    assert.ok(sim.std.options.last_story);
});

test("prácticas y clasificación: ni tarjeta ni historia", () => {
    for (const kind of ["practice", "qualifying"]) {
        const sim = start({ seed: 3, laps: 8, speed: 8, kind });
        sim.run((s) => { assert.equal(s.drawn(), null); return false; });
        sim.end();
        assert.equal(sim.std.options.last_story, undefined);
    }
});

test("carrera abandonada a medias: la historia guardada es la de antes", () => {
    const sim = start({ seed: 3, laps: 20, speed: 8, options: { last_story: "antes" } });
    sim.run((s) => s.time > 500);
    sim.end();
    assert.equal(sim.std.options.last_story, "antes");
    assert.doesNotMatch(render(sim.std), /More Action score/);
});

test("acaba sin que se vea la bandera (el final simulado): sale el panel, sin inventar quién gana", () => {
    const sim = start({ seed: 3, laps: 20, speed: 8 });
    sim.run((s) => s.session.lap >= 19);
    sim.end();
    assert.match(render(sim.std), /More Action score/);
    const s = sim.main.parts.unpack(sim.std.options.last_story);
    assert.ok(s && !s.e.some((x) => x[1] === "finish"));
});

test("volver al menú después de la bandera: la historia se guarda entera", () => {
    const sim = start({ seed: 3, laps: 12, speed: 8 });
    sim.run((s) => s.state === "chequered" && s.view()[1].finished);
    const list = sim.std.race;
    Object.defineProperty(list, "cars", { get: () => [] });
    sim.end();
    const s = sim.main.parts.unpack(sim.std.options.last_story);
    assert.equal(s.e.at(-1)[1], "finish");
    assert.ok(s.score > 0);
});

test("vueltas simuladas de golpe: no se guarda media historia", () => {
    const sim = start({ seed: 3, laps: 40, speed: 8, options: { last_story: "antes" } });
    sim.run((s) => s.time > 500);
    sim.cars.forEach((c) => { c.dist += 25; });
    sim.run();
    sim.end();
    assert.equal(sim.std.options.last_story, "antes");
});

test("bandera roja: una, aunque el aviso se repita, y las líneas del final siempre caben", () => {
    const s = parts().story({ race: "R" });
    for (const f of ["red", "yellow", "red", "none", "red", "red-ended", "red"])
        s.flag(f, 5);
    assert.equal(s.n.red, 2);
    for (let i = 0; i < 80; i++)
        s.out(car(1000 + i, 5), 5, 6);
    s.fastest(car(1, 1), 80, 9);
    const end = s.finish([car(1, 1, null, { finished: true }), car(2, 2, 3, { gap: 3 })], 10, true);
    assert.deepEqual(end.e.slice(-2).map((x) => x[1]), ["fast", "finish"]);
});

test("reiniciar la carrera: la cuenta empieza otra vez", () => {
    const sim = start({ seed: 3, laps: 12, speed: 8, incidents: 0.02 });
    sim.run((s) => s.time > 700);
    sim.time = 0;
    sim.cars.forEach((c, i) => Object.assign(c, { dist: -i * 0.0022, lap: 0, pit: 0, stopped: 0, dnf: false }));
    sim.sc = sim.vsc = 0;
    sim.step();
    let out = 0;
    sim.std.events.on("retirement", () => out++);
    sim.run();
    sim.end();
    assert.equal(sim.main.parts.unpack(sim.std.options.last_story).n.dnf, out);
});

test("partida cargada con la carrera empezada: tarjeta sí, historia a medias no", () => {
    const main = loadAmd(MAIN);
    const sim = makeRace({ seed: 5, laps: 20, speed: 2 });
    sim.begin();
    sim.run((s) => s.time > 300);
    main.parts.setClock(() => sim.wall);
    main.load(sim.std);
    let card = null;
    sim.run((s) => { card = card || s.std.mounts.find((x) => x.area === "weekend.bottom").props.card(); return s.time > 900; });
    assert.ok(card);
    sim.run();
    sim.end();
    assert.equal(sim.std.options.last_story, undefined);
});

test("la página: vacía, en carrera, al acabar y desde la partida guardada", () => {
    const main = loadAmd(MAIN);
    const text = (std) => { const walk = (n) => (n === null ? "" : typeof n === "string" ? n : n.children.map(walk).join(" ")); return walk(expand(std.h(main.StoryPage, { std }))); };
    const sim = makeRace({ seed: 9, laps: 14, speed: 8, incidents: 0.01, options: { last_story: "" } });
    main.parts.setClock(() => sim.wall);
    main.load(sim.std);
    assert.match(text(sim.std), /No race yet/);
    sim.begin();
    sim.run((s) => s.time > 600);
    assert.match(text(sim.std), /Test Grand Prix.*so far/s);
    sim.run();
    sim.end();
    const after = text(sim.std);
    assert.match(after, /FINISH.* wins/s);
    assert.doesNotMatch(after, /so far/);
    const other = loadAmd(MAIN); // la sede: otra vista
    const hub = makeRace({ options: { last_story: sim.std.options.last_story } });
    const walk = (n) => (n === null ? "" : typeof n === "string" ? n : n.children.map(walk).join(" "));
    assert.equal(walk(expand(hub.std.h(other.StoryPage, { std: hub.std }))), after);
    for (const bad of ["x", "{}", "[]", '{"v":2}', '{"v":1,"e":[1],"n":{},"score":1}', null, 5]) {
        hub.std.options.last_story = bad;
        assert.match(walk(expand(hub.std.h(other.StoryPage, { std: hub.std }))), /No race yet/);
    }
});

test("el panel final: nota, números, y abre la historia", () => {
    const sim = start({ seed: 9, laps: 14, speed: 8, incidents: 0.01 });
    sim.run((s) => s.state === "chequered");
    assert.match(render(sim.std), /More Action score · Chaos/);
    assert.match(render(sim.std), /CLOSEST RIVALS.*BIGGEST CLIMB.*SEE THE RACE STORY/s);
    assert.ok(classes(sim.std).includes("ma-end"));
    let open = null;
    const walk = (n) => { if (!n || typeof n === "string") return; if (n.props.className === "ma-open") open = n.props.onClick; n.children.forEach(walk); };
    sim.std.mounts.forEach((m) => walk(expand(sim.std.h(m.comp, Object.assign({ std: sim.std }, m.props)))));
    open();
    assert.deepEqual(sim.std.menu.opened, ["story"]);
    assert.equal(render(sim.std).includes("Action score"), false);
});

test("una historia enorme se recorta por lo menos importante", () => {
    const { pack, unpack } = parts();
    const e = [];
    for (let i = 0; i < 60; i++)
        e.push([i, ["climb", "battle", "lead", "out", "sc"][i % 5], "x".repeat(150)]);
    const s = { v: 1, race: "R", kind: "race", laps: 60, intensity: "chaos", edition: "standard", levels: null, score: 50, n: {}, battle: null, climb: null, e };
    const back = unpack(pack(s));
    assert.ok(back && pack(s).length <= 7000);
    assert.ok(back.e.some((x) => x[1] === "sc") && !back.e.some((x) => x[1] === "climb"));
});
