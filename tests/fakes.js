// A fake Swofty Std for the tests: records mounts and event handlers, holds timers until fired, renders h() to text.
"use strict";

function h(tag, props, ...children) {
    return { tag, props: props || {}, children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false) };
}

function textOf(node) {
    if (node === null || node === undefined || node === false)
        return "";
    if (typeof node !== "object")
        return String(node);
    if (typeof node.tag === "function")
        return textOf(node.tag(Object.assign({}, node.props, { children: node.children })));
    return node.children.map(textOf).join(" ");
}

function fakeStd(options) {
    const handlers = {};
    const timers = [];
    const opts = Object.assign({ race_badge: true, intensity: "chaos", edition: "strategy" }, options || {});
    const std = {
        h,
        options: opts,
        mounts: [],
        timers,
        option: (k, fb) => (k in opts ? opts[k] : fb),
        css: () => ({ remove() {} }),
        log: { info() {}, warn() {}, error() {}, debug() {} },
        ui: { mount: (area, comp, props, o) => { std.mounts.push({ area, comp, props, opts: o }); return { remove() {}, update() {} }; } },
        events: {
            on: (name, cb) => { (handlers[name] = handlers[name] || []).push(cb); return { remove() {} }; },
            emit: (name, e) => (handlers[name] || []).forEach((cb) => cb(e || {})),
        },
        after: (ms, cb) => { const t = { ms, cb, done: false, remove() { t.done = true; } }; timers.push(t); return t; },
        fire: () => timers.filter((t) => !t.done).forEach((t) => { t.done = true; t.cb(); }),
    };
    return std;
}

function render(std) {
    const m = std.mounts[0];
    return m ? textOf(std.h(m.comp, { std })) : "";
}

module.exports = { h, textOf, fakeStd, render };
