"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadAmd } = require("./amd");
const { fakeStd, render, classes } = require("./fakes");

const MAIN = path.join(__dirname, "..", "ui", "swofty", "addons", "alexs.f1m-more-action", "main.js");

// A race started with session:start, the badge already gone.
function race(options, kind) {
    const std = fakeStd(options);
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", { kind: kind || "race" });
    std.fireAll();
    return std;
}

const flag = (std, name, previous) => std.events.emit("flag", { name, previous: previous || "none" });

test("cuadros: cuenta SC, VSC, abandonos y adelantamientos", () => {
    const std = race();
    flag(std, "safety-car");
    flag(std, "safety-car-ending", "safety-car");
    flag(std, "safety-car-ended", "safety-car-ending");
    flag(std, "vsc");
    flag(std, "vsc-ended", "vsc");
    std.events.emit("retirement", { driverId: 1 });
    std.events.emit("retirement", { driverId: 2 });
    for (let i = 0; i < 3; i++)
        std.events.emit("overtake", {});
    assert.equal(render(std), "", "nada antes de la bandera de cuadros");
    flag(std, "chequered");
    const text = render(std);
    assert.match(text, /More Action score · Chaos/);
    assert.match(text, /\b1 SC\b/);
    assert.match(text, /\b1 VSC\b/);
    assert.match(text, /\b2 DNF\b/);
    assert.match(text, /\b3 OVERTAKES\b/);
    assert.match(text, /\b0 RED\b/);
    assert.ok(classes(std).includes("ma-chaos"));
    assert.equal(std.timers.at(-1).ms, 14000);
    std.fireAll();
    assert.equal(render(std), "");
});

test("bandera roja y singular", () => {
    const std = race();
    flag(std, "red");
    std.events.emit("overtake", {});
    flag(std, "chequered");
    const text = render(std);
    assert.match(text, /\b1 RED\b/);
    assert.match(text, /\b1 OVERTAKE\b/);
    assert.doesNotMatch(text, /OVERTAKES/);
});

test("el mismo aviso repetido no cuenta doble", () => {
    const std = race();
    flag(std, "safety-car");
    flag(std, "safety-car", "safety-car");
    flag(std, "chequered");
    assert.match(render(std), /\b1 SC\b/);
});

test("carrera limpia", () => {
    const std = race();
    flag(std, "chequered");
    assert.match(render(std), /\b0 QUIET\b/);
});

test("sprint: también", () => {
    const std = race({}, "sprint");
    std.events.emit("overtake", {});
    flag(std, "chequered");
    assert.match(render(std), /\b1 OVERTAKE\b/);
});

test("libres y clasificación: sin resumen", () => {
    for (const kind of ["practice", "qualifying", "sprint-qualifying"]) {
        const std = race({}, kind);
        flag(std, "chequered");
        std.events.emit("session:end", { kind });
        assert.equal(render(std), "", kind);
    }
});

test("partida cargada con la carrera empezada: sin resumen", () => {
    const std = fakeStd();
    std.race = { session: { inSession: true, kind: "race" } };
    loadAmd(MAIN).load(std);
    std.fireAll();
    std.events.emit("overtake", {});
    flag(std, "chequered");
    assert.equal(render(std), "");
});

test("una carrera nueva empieza las cuentas de cero", () => {
    const std = race();
    for (let i = 0; i < 5; i++)
        std.events.emit("overtake", {});
    flag(std, "chequered");
    std.fireAll();
    std.events.emit("session:start", { kind: "race" });
    std.fireAll();
    std.events.emit("overtake", {});
    flag(std, "chequered");
    assert.match(render(std), /\b1 OVERTAKE\b/);
});

test("apagado: no sale", () => {
    const std = race({ race_summary: false });
    flag(std, "chequered");
    assert.equal(render(std), "");
});

test("con el rótulo apagado, el resumen sigue", () => {
    const std = race({ race_badge: false });
    flag(std, "chequered");
    assert.match(render(std), /\b0 QUIET\b/);
});

test("intensidad desconocida: sale sin ella y no falla", () => {
    const std = race({ intensity: null, edition: "weird" });
    assert.doesNotThrow(() => flag(std, "chequered"));
    const text = render(std);
    assert.match(text, /More Action score/);
    assert.match(text, /\b0 QUIET\b/);
});

test("Custom: el resumen dice CUSTOM y los tres niveles", () => {
    const std = fakeStd({ intensity: "custom", race_level: "mayhem", strategy_level: "spicy", tyres_level: "realistic", edition: "standard", race_badge: false });
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", { kind: "race" });
    std.events.emit("flag", { name: "chequered" });
    const text = render(std);
    assert.match(text, /Custom[\s\S]*RACE MAYHEM · STRATEGY SPICY · TYRES REALISTIC/, "los niveles, debajo");
    assert.ok(classes(std).includes("ma-custom"));
});

test("una intensidad normal: el resumen no lleva niveles", () => {
    const std = fakeStd({ intensity: "chaos", edition: "standard", race_level: "mayhem", race_badge: false });
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", { kind: "race" });
    std.events.emit("flag", { name: "chequered" });
    assert.match(render(std), /\b0 QUIET\b/);
    assert.doesNotMatch(render(std), /RACE MAYHEM/);
});
