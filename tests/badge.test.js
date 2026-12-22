"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadAmd } = require("./amd");
const { fakeStd, render, classes } = require("./fakes");

const MAIN = path.join(__dirname, "..", "ui", "swofty", "addons", "alexs.f1m-more-action", "main.js");

test("sale al empezar sesión y se va a los 6 s", () => {
    const std = fakeStd();
    loadAmd(MAIN).load(std);
    assert.equal(std.mounts.length, 2, "rótulo y resumen");
    assert.ok(std.mounts.every((m) => m.area === "raceweekend.top"));
    assert.equal(render(std), "", "no se ve antes de una sesión");
    std.events.emit("session:start", { stage: 5, name: "Race", kind: "race" });
    const text = render(std);
    assert.match(text, /MORE ACTION/);
    assert.match(text, /CHAOS/);
    assert.match(text, /STRATEGY/);
    assert.equal(std.timers.at(-1).ms, 6000);
    std.fireAll();
    assert.equal(render(std), "");
});

test("edición estándar: solo la intensidad", () => {
    const std = fakeStd({ intensity: "mayhem", edition: "standard" });
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", {});
    const text = render(std);
    assert.match(text, /MAYHEM/);
    assert.doesNotMatch(text, /STANDARD|STRATEGY|PUNCTURES/);
});

test("valor del arranque, no el cambiado después", () => {
    const std = fakeStd();
    loadAmd(MAIN).load(std);
    std.options.intensity = "mayhem";
    std.options.edition = "standard";
    std.events.emit("session:start", {});
    const text = render(std);
    assert.match(text, /CHAOS/);
    assert.match(text, /STRATEGY/);
    assert.doesNotMatch(text, /MAYHEM/);
});

test("cambiada en otra vista antes de cargar esta: manda lo que Play montó", () => {
    // El jugador cambió la intensidad en la sede; la vista del fin de semana carga después y std.option ya da el
    // valor nuevo, pero los paks siguen siendo los del arranque: los que dice el registro que construyó Play.
    const std = fakeStd({ intensity: "mayhem", edition: "standard" });
    std.addon = { id: "alexs.f1m-more-action" };
    std.game = { registry: () => ({ addons: [{ id: "alexs.f1m-more-action", options: { intensity: "chaos", edition: "strategy" } }] }) };
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", {});
    const text = render(std);
    assert.match(text, /CHAOS/);
    assert.match(text, /STRATEGY/);
    assert.doesNotMatch(text, /MAYHEM/);
});

test("registro roto: vuelve a std.option sin fallar", () => {
    const std = fakeStd();
    std.addon = { id: "alexs.f1m-more-action" };
    std.game = { registry: () => { throw new Error("no registry"); } };
    assert.doesNotThrow(() => loadAmd(MAIN).load(std));
    std.events.emit("session:start", {});
    assert.match(render(std), /CHAOS/);
});

test("sesión ya en marcha al cargar: sale sin esperar a session:start", () => {
    const std = fakeStd();
    std.race = { session: { inSession: true } };
    loadAmd(MAIN).load(std);
    const text = render(std);
    assert.match(text, /CHAOS/);
    assert.equal(std.timers.at(-1).ms, 6000);
    std.fireAll();
    assert.equal(render(std), "");
});

test("sin sesión en marcha al cargar: no sale", () => {
    const std = fakeStd();
    std.race = { session: { inSession: false } };
    loadAmd(MAIN).load(std);
    assert.equal(render(std), "");
});

test("sin std.race: no falla", () => {
    const std = fakeStd();
    delete std.race;
    assert.doesNotThrow(() => loadAmd(MAIN).load(std));
    assert.equal(render(std), "");
});

test("opción desconocida: no sale y no falla", () => {
    const std = fakeStd({ intensity: null, edition: "weird" });
    loadAmd(MAIN).load(std);
    assert.doesNotThrow(() => std.events.emit("session:start", {}));
    assert.equal(render(std), "");
});

test("apagado: el rótulo no sale", () => {
    const std = fakeStd({ race_badge: false, race_summary: false });
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", { kind: "race" });
    assert.equal(render(std), "");
});

test("color por intensidad: la clase de la intensidad", () => {
    for (const [intensity, cls] of [["realistic", "ma-realistic"], ["spicy", "ma-spicy"], ["chaos", "ma-chaos"], ["mayhem", "ma-mayhem"]]) {
        const std = fakeStd({ intensity });
        loadAmd(MAIN).load(std);
        std.events.emit("session:start", { kind: "race" });
        assert.ok(classes(std).includes(cls), intensity + " lleva " + cls);
    }
});

test("entra con fundido y sale con fundido", () => {
    const std = fakeStd();
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", { kind: "race" });
    assert.ok(classes(std).includes("ma-fade-in"));
    assert.equal(std.timers.at(-1).ms, 6000);
    std.fire();
    assert.match(render(std), /CHAOS/, "sigue mientras se funde");
    assert.ok(classes(std).includes("ma-fade-out"));
    assert.equal(std.timers.at(-1).ms, 500);
    std.fire();
    assert.equal(render(std), "");
});

test("una sesión nueva mientras se funde: vuelve a entrar entero", () => {
    const std = fakeStd();
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", { kind: "race" });
    std.fire();
    std.events.emit("session:start", { kind: "race" });
    assert.ok(classes(std).includes("ma-fade-in"));
    assert.equal(std.pending().length, 1, "solo un temporizador vivo");
});

test("solo carrera y sprint: no sale en libres ni en clasificación", () => {
    const std = fakeStd({ badge_sessions: "race" });
    loadAmd(MAIN).load(std);
    for (const kind of ["practice", "qualifying", "sprint-qualifying"]) {
        std.events.emit("session:start", { kind });
        assert.equal(render(std), "", kind);
    }
    std.events.emit("session:start", { kind: "sprint" });
    assert.match(render(std), /CHAOS/);
    std.fireAll();
    std.events.emit("session:start", { kind: "race" });
    assert.match(render(std), /CHAOS/);
});

test("solo carrera y sprint: partida cargada en libres no sale", () => {
    const std = fakeStd({ badge_sessions: "race" });
    std.race = { session: { inSession: true, kind: "practice" } };
    loadAmd(MAIN).load(std);
    assert.equal(render(std), "");
});

test("todas las sesiones (por defecto): sale en libres", () => {
    const std = fakeStd();
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", { kind: "practice" });
    assert.match(render(std), /CHAOS/);
});

test("una sesión nueva reinicia los 6 s", () => {
    const std = fakeStd();
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", {});
    std.events.emit("session:start", {});
    assert.equal(std.timers.filter((t) => !t.done).length, 1, "solo un temporizador vivo");
});

const CUSTOM = { intensity: "custom", race_level: "mayhem", strategy_level: "spicy", tyres_level: "realistic", edition: "standard" };

test("Custom: CUSTOM, los tres niveles y el tono ma-custom", () => {
    const std = fakeStd(CUSTOM);
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", { kind: "race" });
    const text = render(std);
    assert.match(text, /CUSTOM/);
    assert.match(text, /RACE MAYHEM · STRATEGY SPICY · TYRES REALISTIC/);
    const cls = classes(std);
    assert.ok(cls.includes("ma-custom"));
    assert.ok(cls.includes("ma-badge-levels"));
    assert.ok(cls.includes("ma-badge-intensity"));
});

test("Custom: un nivel que falta vale REALISTIC; los niveles salen de lo que Play montó", () => {
    const std = fakeStd({ intensity: "custom", edition: "standard" });
    std.addon = { id: "alexs.f1m-more-action" };
    std.game = { registry: () => ({ addons: [{ id: "alexs.f1m-more-action", options: { intensity: "custom", edition: "standard", strategy_level: "mayhem" } }] }) };
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", { kind: "race" });
    assert.match(render(std), /RACE REALISTIC · STRATEGY MAYHEM · TYRES REALISTIC/);
});

test("Custom con edición: la edición sale también", () => {
    const std = fakeStd(Object.assign({}, CUSTOM, { edition: "strategy" }));
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", { kind: "race" });
    assert.match(render(std), /CUSTOM[\s\S]*STRATEGY[\s\S]*RACE MAYHEM · STRATEGY SPICY/, "la edición arriba, los niveles debajo");
    assert.ok(classes(std).includes("ma-stack"));
});

test("una intensidad normal no lleva niveles", () => {
    const std = fakeStd({ intensity: "spicy", edition: "standard", race_level: "mayhem" });
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", { kind: "race" });
    assert.doesNotMatch(render(std), /RACE MAYHEM/);
    assert.ok(!classes(std).includes("ma-badge-levels"));
    assert.ok(!classes(std).includes("ma-stack"), "una sola línea");
});
