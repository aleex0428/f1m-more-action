// A fake Swofty Std for the tests: records mounts and event handlers, holds timers until fired, renders h() to text.
"use strict";

function h(tag, props, ...children) {
    return { tag, props: props || {}, children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false) };
}

// Runs the function components, leaving a tree of plain tags and text.
function expand(node) {
    if (node === null || node === undefined || node === false)
        return null;
    if (typeof node !== "object")
        return String(node);
    if (typeof node.tag === "function")
        return expand(node.tag(Object.assign({}, node.props, { children: node.children })));
    return { tag: node.tag, props: node.props, children: node.children.map(expand).filter((c) => c !== null) };
}

function textOf(node) {
    const n = expand(node);
    const walk = (x) => (x === null ? "" : typeof x === "string" ? x : x.children.map(walk).join(" "));
    return walk(n);
}

function classesOf(node) {
    const out = [];
    const walk = (x) => {
        if (!x || typeof x === "string")
            return;
        if (x.props && x.props.className)
            out.push(...String(x.props.className).split(/\s+/));
        x.children.forEach(walk);
    };
    walk(expand(node));
    return out;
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
        pending: () => timers.filter((t) => !t.done),
        // Fires the timers that are pending now; ones they start wait for the next call.
        fire: () => std.pending().forEach((t) => { t.done = true; t.cb(); }),
        // Fires until no timer is left.
        fireAll: () => { for (let i = 0; i < 20 && std.pending().length; i++) std.fire(); },
    };
    return std;
}

function trees(std) {
    return std.mounts.map((m) => std.h(m.comp, Object.assign({ std }, m.props)));
}

// The text of every mounted component, joined.
function render(std) {
    return trees(std).map(textOf).filter((t) => t !== "").join(" | ");
}

function classes(std) {
    return trees(std).flatMap(classesOf);
}

module.exports = { h, expand, textOf, classesOf, fakeStd, render, classes };
