// More Action: the in-race badge. At the start of every session of the race weekend it shows, for a few seconds,
// the intensity and edition the game was started with ("MORE ACTION · CHAOS · STRATEGY"). It never touches the
// simulation, which lives in the pak sets. The values are read once in load(): a setting changed with the game
// running only mounts a different pak set the next time the game starts, so the badge must say what is loaded.
define(["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });

    const SHOW_MS = 6000;
    const INTENSITY = { realistic: "REALISTIC", spicy: "SPICY", chaos: "CHAOS", mayhem: "MAYHEM" };
    const EDITION = { standard: "", "no-pit-puncture": "NO EXTRA PUNCTURES", strategy: "STRATEGY" };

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

    exports.load = function (std) {
        if (std.option("race_badge", true) === false)
            return;
        const built = builtOptions(std);
        const pick = (key) => (built && key in built ? built[key] : std.option(key, null));
        const intensity = INTENSITY[pick("intensity")] || null;
        const edition = Object.prototype.hasOwnProperty.call(EDITION, pick("edition")) ? EDITION[pick("edition")] : null;
        let visible = false;
        let timer = null;

        function show() {
            visible = true;
            if (timer)
                timer.remove();
            timer = std.after(SHOW_MS, () => { visible = false; timer = null; });
        }

        std.events.on("session:start", show);
        // [1.3.3] A save loaded with a session already running sends no session:start for it: show it once now.
        const session = std.race && std.race.session;
        if (session && session.inSession === true)
            show();

        function Badge(props) {
            if (!visible || !intensity || edition === null)
                return null;
            const h = props.std.h;
            return h("div", { className: "ma-badge" },
                h("span", { className: "ma-badge-name" }, "MORE ACTION"),
                h("span", { className: "ma-badge-intensity" }, intensity),
                edition ? h("span", { className: "ma-badge-edition" }, edition) : null);
        }

        std.css("main.css");
        std.ui.mount("raceweekend.top", Badge, {}, { live: true });
    };
});
