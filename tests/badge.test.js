"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadAmd } = require("./amd");
const { fakeStd, render } = require("./fakes");

const MAIN = path.join(__dirname, "..", "ui", "swofty", "addons", "alexs.f1m-more-action", "main.js");

test("sale al empezar sesión y se va a los 6 s", () => {
    const std = fakeStd();
    loadAmd(MAIN).load(std);
    assert.equal(std.mounts.length, 1);
    assert.equal(std.mounts[0].area, "raceweekend.top");
    assert.equal(render(std), "", "no se ve antes de una sesión");
    std.events.emit("session:start", { stage: 5, name: "Race", kind: "race" });
    const text = render(std);
    assert.match(text, /MORE ACTION/);
    assert.match(text, /CHAOS/);
    assert.match(text, /STRATEGY/);
    assert.equal(std.timers.at(-1).ms, 6000);
    std.fire();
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
    std.fire();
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

test("apagado: no monta nada", () => {
    const std = fakeStd({ race_badge: false });
    loadAmd(MAIN).load(std);
    assert.equal(std.mounts.length, 0);
});

test("una sesión nueva reinicia los 6 s", () => {
    const std = fakeStd();
    loadAmd(MAIN).load(std);
    std.events.emit("session:start", {});
    std.events.emit("session:start", {});
    assert.equal(std.timers.filter((t) => !t.done).length, 1, "solo un temporizador vivo");
});
