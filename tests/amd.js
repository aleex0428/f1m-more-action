// Minimal AMD loader for the tests: runs a module written as define([deps], factory) in Node.
// "require" and "exports" are handled as RequireJS does; "./x" is resolved against the module's own folder.
"use strict";
const fs = require("node:fs");
const path = require("node:path");

function loadAmd(file) {
    const full = path.resolve(file.endsWith(".js") ? file : file + ".js");
    const exports = {};
    const dir = path.dirname(full);
    let defined = false;
    function define(deps, factory) {
        if (typeof deps === "function") {
            factory = deps;
            deps = ["require", "exports"];
        }
        defined = true;
        const args = deps.map((d) => d === "require" ? (x) => loadAmd(path.resolve(dir, x)) : d === "exports" ? exports : loadAmd(path.resolve(dir, d)));
        factory.apply(null, args);
    }
    define.amd = {};
    new Function("define", fs.readFileSync(full, "utf8"))(define);
    if (!defined)
        throw new Error(full + " does not call define()");
    return exports;
}

module.exports = { loadAmd };
