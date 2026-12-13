/* Figure OS - phone and tablet support.
   Loaded after script.js. On a desktop with a mouse it only adds listeners that
   stay idle (they react to touch input only) and puts no classes on <body>. */
(function () {
    'use strict';

    var body = document.body;
    var root = document.documentElement;
    var mqCompact = window.matchMedia('(max-width: 768px)');
    var mqTouch = window.matchMedia('(hover: none) and (pointer: coarse)');

    function isCompact() { return body.classList.contains('fos-compact'); }
    function $(id) { return document.getElementById(id); }

    /* ---------- Layout mode ---------- */

    function syncViewportVars() {
        if (!isCompact()) {
            root.style.removeProperty('--fos-vv-h');
            root.style.removeProperty('--fos-vv-top');
            return;
        }
        var vv = window.visualViewport;
        var h = vv ? vv.height : window.innerHeight;
        var top = vv ? Math.max(0, vv.offsetTop) : 0;
        root.style.setProperty('--fos-vv-h', Math.round(h) + 'px');
        root.style.setProperty('--fos-vv-top', Math.round(top) + 'px');
    }

    function syncDesktopTop() {
        if (!isCompact()) { root.style.removeProperty('--fos-desk-top'); return; }
        var top = 0;
        var sb = $('right-sidebar');
        if (sb && !sb.classList.contains('sidebar-hidden') && getComputedStyle(sb).display !== 'none') {
            var r = sb.getBoundingClientRect();
            if (r.height > 0) top = r.bottom;
        }
        if (!top) {
            var hud = $('hud-top');
            if (hud && getComputedStyle(hud).display !== 'none') top = hud.getBoundingClientRect().bottom;
        }
        if (!top) top = 60;
        root.style.setProperty('--fos-desk-top', Math.round(top + 8) + 'px');
    }

    function syncDock() {
        if (!isCompact()) return;
        var dw = $('dock-wrapper');
        if (!dw) return;
        var open = document.querySelector('#windows-layer > .window.active:not(.minimized)');
        if (open) dw.classList.add('dock-hidden');
    }

    function applyMode() {
        var wasCompact = isCompact();
        var compact = mqCompact.matches;
        var touch = mqTouch.matches || (compact && navigator.maxTouchPoints > 0);
        body.classList.toggle('fos-compact', compact);
        body.classList.toggle('fos-touch', touch);
        syncViewportVars();
        syncDesktopTop();
        if (wasCompact !== compact && typeof window.endImmersiveMode === 'function') {
            try { window.endImmersiveMode(); } catch (e) {}
        }
        var hint = document.querySelector('#boot-layer .boot__hint');
        if (hint) {
            if (!hint.dataset.fosDesktopText) hint.dataset.fosDesktopText = hint.textContent;
            hint.textContent = touch ? 'Double-tap to skip' : hint.dataset.fosDesktopText;
        }
    }

    function onChange(mq, fn) {
        if (mq.addEventListener) mq.addEventListener('change', fn);
        else if (mq.addListener) mq.addListener(fn);
    }
    onChange(mqCompact, applyMode);
    onChange(mqTouch, applyMode);
    window.addEventListener('resize', function () { syncViewportVars(); syncDesktopTop(); });
    window.addEventListener('orientationchange', function () { setTimeout(applyMode, 250); });
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', syncViewportVars);
        window.visualViewport.addEventListener('scroll', syncViewportVars);
    }
    applyMode();
    setTimeout(syncDesktopTop, 1200);

    var sbEl = $('right-sidebar');
    if (sbEl && window.MutationObserver) {
        new MutationObserver(function () { setTimeout(syncDesktopTop, 400); })
            .observe(sbEl, { attributes: true, attributeFilter: ['class', 'style'], childList: true, subtree: true });
    }

    /* On a phone every window is full screen, so hide the dock whenever an app is showing */
    ['startImmersiveMode', 'endImmersiveMode'].forEach(function (name) {
        var orig = window[name];
        if (typeof orig !== 'function') return;
        window[name] = function () {
            var r = orig.apply(this, arguments);
            syncDock();
            return r;
        };
    });

    /* ---------- Touch input ---------- */

    var LONG_PRESS_MS = 450;
    var MOVE_SLOP = 10;
    var lastTouchEnd = 0;
    var T = null;

    // Pressed and moved straight away (tablet layout only): window title bars, resize corner, dock handle
    var DRAG_NOW = '.win-header, .win-resize-handle, .dock-drag-notch-wrap';
    var DRAG_NOW_SKIP = '.win-controls, .win-options-wrap, .win-nav-group, button, input, select, textarea, a';
    // Press and hold, then move: app icons
    var DRAG_LONG = '.dock-item:not(.dock-control-btn), .drawer-item, .desktop-app, .f-app';

    function isEditable(el) {
        if (!el || !el.closest) return false;
        return !!el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
    }

    function recentTouch() { return Date.now() - lastTouchEnd < 800; }

    function fire(type, x, y, target) {
        var ev = new MouseEvent(type, {
            bubbles: true, cancelable: true, view: window,
            clientX: x, clientY: y, screenX: x, screenY: y,
            button: type === 'contextmenu' ? 2 : 0,
            buttons: type === 'mouseup' ? 0 : (type === 'contextmenu' ? 2 : 1)
        });
        var t = target || document.elementFromPoint(x, y) || body;
        t.dispatchEvent(ev);
        return ev;
    }

    function canLongDrag(el) {
        if (!el) return false;
        // On a phone the desktop is a tidy grid, so icons are not dragged around (that would move them on desktop too)
        if (isCompact() && el.classList.contains('desktop-app')) return false;
        return true;
    }

    function widgetMoving() {
        try { return typeof isMovingWidget !== 'undefined' && isMovingWidget === true; } catch (e) { return false; }
    }

    function reset() {
        if (T && T.timer) clearTimeout(T.timer);
        T = null;
    }

    document.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 1) {
            if (T && T.started) fire('mouseup', T.x, T.y);
            reset();
            return;
        }
        var t = e.touches[0];
        var el = e.target;
        if (isEditable(el) || !el.closest) { reset(); return; }

        T = { x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, el: el, mode: 'long', started: false, held: false, timer: null };

        if (widgetMoving()) { T.mode = 'follow'; return; }

        var now = el.closest(DRAG_NOW);
        if (now && !isCompact() && !el.closest(DRAG_NOW_SKIP)) { T.mode = 'now'; return; }

        T.dragTarget = el.closest(DRAG_LONG);
        T.timer = setTimeout(function () {
            if (!T) return;
            T.held = true;
            if (navigator.vibrate) { try { navigator.vibrate(8); } catch (err) {} }
        }, LONG_PRESS_MS);
    }, { capture: true, passive: true });

    document.addEventListener('touchmove', function (e) {
        if (!T) return;
        var t = e.touches[0];
        if (!t) return;
        T.x = t.clientX; T.y = t.clientY;
        var dist = Math.hypot(T.x - T.x0, T.y - T.y0);

        if (T.mode === 'follow') {
            if (e.cancelable) e.preventDefault();
            T.started = true;
            fire('mousemove', T.x, T.y);
            return;
        }

        if (T.mode === 'now') {
            if (!T.started && dist > 4) {
                T.started = true;
                fire('mousedown', T.x0, T.y0, T.el);
            }
            if (T.started) {
                if (e.cancelable) e.preventDefault();
                fire('mousemove', T.x, T.y);
            }
            return;
        }

        // long-press mode
        if (!T.held) {
            if (dist > MOVE_SLOP) reset(); // it is a scroll or a swipe, leave it to the browser
            return;
        }
        if (e.cancelable) e.preventDefault();
        if (T.dragTarget && canLongDrag(T.dragTarget)) {
            if (!T.started) {
                T.started = true;
                if (typeof hideAllCtx === 'function') { try { hideAllCtx(); } catch (err) {} }
                fire('mousedown', T.x0, T.y0, T.el);
            }
            fire('mousemove', T.x, T.y);
        }
    }, { capture: true, passive: false });

    function finish(e, cancelled) {
        lastTouchEnd = Date.now();
        if (!T) return;
        var s = T;
        reset();

        if (s.mode === 'follow' || s.mode === 'now') {
            if (s.started) {
                if (e.cancelable) e.preventDefault();
                fire('mouseup', s.x, s.y);
            }
            return;
        }

        if (!s.held) return; // a normal tap: the browser sends its own click
        if (e.cancelable) e.preventDefault(); // no click after a long press
        if (s.started) {
            fire('mouseup', s.x, s.y);
        } else if (!cancelled) {
            // Press and hold without moving = right-click
            fire('contextmenu', s.x0, s.y0, s.el);
        }
    }

    document.addEventListener('touchend', function (e) { finish(e, false); }, { capture: true, passive: false });
    document.addEventListener('touchcancel', function (e) { finish(e, true); }, { capture: true, passive: false });

    // Phones send their own "right-click" on a long press; ours comes when the finger lifts instead
    window.addEventListener('contextmenu', function (e) {
        if (!e.isTrusted || isEditable(e.target)) return;
        if (T || recentTouch()) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, true);

    /* Desktop icons open with a double-click on a computer; one tap opens them on touch */
    document.addEventListener('dblclick', function (e) {
        if (recentTouch() && e.target.closest && e.target.closest('.desktop-app')) {
            e.stopPropagation();
            e.preventDefault();
        }
    }, true);

    document.addEventListener('click', function (e) {
        if (!recentTouch() || !e.target.closest) return;
        var d = e.target.closest('.desktop-app');
        if (!d) return;
        if (typeof DragSystem !== 'undefined' && DragSystem.isDragMove) return;
        var item = (typeof desktopLayout !== 'undefined') ? desktopLayout[parseInt(d.getAttribute('data-idx'), 10)] : null;
        if (!item || item.type === 'folder' || !item.id) return; // folders already open on a tap
        if (typeof toggleApp === 'function') toggleApp(item.id);
    });

    /* Swipe left and right between App Library pages */
    var pages = $('drawer-pages-wrapper');
    if (pages) {
        var sw = null;
        pages.addEventListener('touchstart', function (e) {
            if (e.touches.length !== 1) { sw = null; return; }
            sw = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
        }, { passive: true });
        pages.addEventListener('touchend', function (e) {
            if (!sw) return;
            var c = e.changedTouches[0];
            var dx = c.clientX - sw.x, dy = c.clientY - sw.y;
            sw = null;
            if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            if (typeof Hubertsetdrawerpagenn !== 'function' || typeof currentDrawerPage === 'undefined') return;
            if (e.cancelable) e.preventDefault();
            Hubertsetdrawerpagenn(currentDrawerPage + (dx < 0 ? 1 : -1));
        }, { passive: false });
    }

    /* Swipe up from the bottom edge to bring the dock back over a full-screen app */
    var edge = null;
    document.addEventListener('touchstart', function (e) {
        var dw = $('dock-wrapper');
        if (!dw || e.touches.length !== 1) { edge = null; return; }
        var t = e.touches[0];
        if (dw.classList.contains('dock-hidden') && t.clientY >= window.innerHeight - 28) {
            edge = { y: t.clientY };
        } else {
            edge = null;
            // Tapping away from a dock that was brought back over an app hides it again
            var appShowing = isCompact()
                ? document.querySelector('#windows-layer > .window.active:not(.minimized)')
                : document.querySelector('#windows-layer > .window.active:not(.minimized):not(.small-mode)');
            if (body.classList.contains('fos-touch') && appShowing && !dw.classList.contains('dock-hidden')
                && !dw.contains(e.target) && !(e.target.closest && e.target.closest('#dock-trigger'))) {
                dw.classList.add('dock-hidden');
            }
        }
    }, { capture: true, passive: true });
    document.addEventListener('touchend', function (e) {
        if (!edge) return;
        var c = e.changedTouches[0];
        var dy = c.clientY - edge.y;
        edge = null;
        if (dy < -30) {
            var dw = $('dock-wrapper');
            if (dw) dw.classList.remove('dock-hidden');
        }
    }, { capture: true, passive: true });

    /* Double-tap skips the boot video, like pressing Enter twice */
    var lastBootTap = 0;
    var bootLayer = $('boot-layer');
    if (bootLayer) {
        bootLayer.addEventListener('touchend', function (e) {
            if (typeof bootActive === 'undefined' || !bootActive || typeof skipBootSequence !== 'function') return;
            if (e.target.closest && e.target.closest('#boot-btn')) return;
            var now = Date.now();
            if (now - lastBootTap < 400) {
                lastBootTap = 0;
                if (e.cancelable) e.preventDefault();
                skipBootSequence();
            } else {
                lastBootTap = now;
            }
        }, { passive: false });
    }
})();
