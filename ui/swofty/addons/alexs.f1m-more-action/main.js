// More Action: the in-race badge and the race summary. Neither touches the simulation, which lives in the pak sets.
// - The badge: at the start of a session it shows, for a few seconds, the intensity and edition the game was started
//   with ("MORE ACTION · CHAOS · STRATEGY"; Custom adds the three levels), in the intensity's colour, fading in and out.
// - The summary: at the chequered flag of a race or sprint, for 10 s, what that race had: safety cars, virtual safety
//   cars, red flags, retirements and overtakes, counted from the session's own start. Custom adds its levels too.
// The values are read once in load(): a setting changed with the game running only mounts a different pak set the
// next time the game starts, so both must say what is loaded.
define(["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });

    const SHOW_MS = 6000;
    const SUMMARY_MS = 10000;
    const FADE_MS = 500;
    const INTENSITY = { realistic: "REALISTIC", spicy: "SPICY", chaos: "CHAOS", mayhem: "MAYHEM", custom: "CUSTOM" };
    const LEVELS = { realistic: "REALISTIC", spicy: "SPICY", chaos: "CHAOS", mayhem: "MAYHEM" };
    const EDITION = { standard: "", "no-pit-puncture": "NO EXTRA PUNCTURES", strategy: "STRATEGY" };
    const RACES = { race: true, sprint: true };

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
        self.fade = () => (self.phase === "out" ? "ma-fade-out" : "ma-fade-in");
        return self;
    }

    function plural(n, one, many) {
        return n + " " + (n === 1 ? one : many);
    }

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
        const wantBadge = std.option("race_badge", true) !== false;
        const wantSummary = std.option("race_summary", true) !== false;
        const raceOnly = std.option("badge_sessions", "all") === "race";
        if (!wantBadge && !wantSummary)
            return;
        std.css("main.css");
        const h = std.h;
        // One line. Custom puts its three levels on a second line under it, so the widest mix (three REALISTIC with
        // NO EXTRA PUNCTURES) takes half the width.
        const strip = (className, items) => levels
            ? h("div", { className: "ma-badge ma-stack " + className },
                h("div", { className: "ma-row" }, items),
                h("span", { className: "ma-badge-levels" }, levels))
            : h("div", { className: "ma-badge " + className }, items);

        if (wantBadge) {
            const badge = shown(std, SHOW_MS);
            const start = (kind) => {
                if (!raceOnly || RACES[kind])
                    badge.show();
            };
            std.events.on("session:start", (e) => start(e && e.kind));
            // [1.3.3] A save loaded with a session already running sends no session:start for it: show it once now.
            const session = std.race && std.race.session;
            if (session && session.inSession === true)
                start(session.kind);

            const Badge = () => {
                if (!badge.phase || !intensity || edition === null)
                    return null;
                return strip(tone + " " + badge.fade(), [
                    h("span", { key: "name", className: "ma-badge-name" }, "MORE ACTION"),
                    h("span", { key: "intensity", className: "ma-badge-intensity" }, intensity),
                    edition ? h("span", { key: "edition", className: "ma-badge-edition" }, edition) : null]);
            };
            std.ui.mount("raceweekend.top", Badge, {}, { live: true });
        }

        if (wantSummary) {
            const summary = shown(std, SUMMARY_MS);
            // Counted only for a race or sprint whose session:start this view saw: a save loaded mid-race would give
            // part of the race as if it were all of it.
            let count = null;
            let last = null;
            std.events.on("session:start", (e) => {
                count = e && RACES[e.kind] ? { sc: 0, vsc: 0, red: 0, dnf: 0, overtakes: 0 } : null;
                last = null;
            });
            const finish = () => {
                if (!count || count.done)
                    return;
                count.done = true;
                summary.show();
            };
            std.events.on("flag", (e) => {
                const name = e && e.name;
                const repeat = name === last || (e && e.previous === name);
                last = name;
                if (!count || count.done || repeat)
                    return;
                if (name === "safety-car")
                    count.sc++;
                else if (name === "vsc")
                    count.vsc++;
                else if (name === "red")
                    count.red++;
                else if (name === "chequered")
                    finish();
            });
            std.events.on("session:end", finish);
            std.events.on("retirement", () => { if (count && !count.done) count.dnf++; });
            std.events.on("overtake", () => { if (count && !count.done) count.overtakes++; });

            const Summary = () => {
                if (!summary.phase || !count)
                    return null;
                const items = [];
                if (count.sc) items.push(count.sc + " SC");
                if (count.vsc) items.push(count.vsc + " VSC");
                if (count.red) items.push(count.red + " RED");
                if (count.dnf) items.push(count.dnf + " DNF");
                if (count.overtakes) items.push(plural(count.overtakes, "OVERTAKE", "OVERTAKES"));
                if (!items.length) items.push("CLEAN RACE");
                return strip("ma-summary " + tone + " " + summary.fade(), [
                    h("span", { key: "name", className: "ma-badge-name" }, "MORE ACTION"),
                    intensity ? h("span", { key: "intensity", className: "ma-badge-intensity" }, intensity) : null
                ].concat(items.map((t, i) => h("span", { key: i, className: "ma-summary-item" }, t))));
            };
            std.ui.mount("raceweekend.top", Summary, {}, { live: true });
        }
    };
});
