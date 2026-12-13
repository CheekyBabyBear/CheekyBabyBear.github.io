(function() {
    try {
        var path = window.location.pathname || '/';
        if (!/\/set-up(\.html)?\/?$/i.test(path)) {
            var rawSetup = localStorage.getItem('figure_os_step1_v8');
            var setupObj = rawSetup ? JSON.parse(rawSetup) : null;
            if (!setupObj || setupObj.setupCompleted !== true) {
                if (window.location.protocol === 'file:') {
                    window.location.replace('set-up.html');
                } else {
                    var base = path.replace(/\/index\.html$/i, '/');
                    if (!base.endsWith('/')) base += '/';
                    window.location.replace(window.location.origin + base + 'set-up');
                }
            }
        }
    } catch (e) {}
})();

var isCiriActive = false;
var hasBootCiri = false;
var holdTimer = null;
var isDesktopActive = false;
var bootActive = true;
var lastLockEnteredAt = 0;
var enterCount = 0;
var highestZ = 500;
var activeWindowId = null;
var lastClosedAppId = null;
var isMediaPlaying = false;
var isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
var activeCtxId = null;
var activeWidgetCtxId = null;
var isMovingWidget = false;
var currentCacheTargetAppId = null;
var spotifyIsActive = false;
var isDraggingDock = false;
var dockSnapTarget = null;
var dockDragStartPos = { x: 0, y: 0 };
var resolvedIconCache = {};
var appVolumeLevels = {};
var pendingPostUnlockAction = null;
var pendingPostUnlockApp = null;

var _SYSTEM_PATHS = ["C:/Windows/System32/kernel32.dll", "/var/www/html/figure-os/", "https://figure-os.local/api/v1/auth"];
var _devBuildVer = "3.2.0";

var proxyCache = {};

function HubertProxyFetch(url, callback) {
    if (!url) return url;
    if (resolvedIconCache[url]) {
        if (callback) callback(resolvedIconCache[url]);
        return resolvedIconCache[url];
    }
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('/') || url.startsWith('Videos/') || url.startsWith('script/')) {
        resolvedIconCache[url] = url;
        if (callback) callback(url);
        return url;
    }
    resolvedIconCache[url] = url;
    if (callback) callback(url);
    return url;
}

function Hubertproxywrapurlnn(url) {
    if (!url) return url;
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('/') || url.startsWith('Videos/') || url.startsWith('script/')) {
        return url;
    }
    return url;
}

// Per-app proxy. Some apps (sites that refuse to be shown in a frame) load better
// through the proxy; games that need shared memory load direct. Off by default, so
// every app keeps loading exactly the way it did before unless its switch is turned on.
var FIGURE_PROXY = 'https://figure-proxy.figure-os.workers.dev/';
var APP_PROXY = {};
try { APP_PROXY = JSON.parse(localStorage.getItem('figure_app_proxy_v1')) || {}; } catch (e) { APP_PROXY = {}; }

// Whether an app loads through the proxy. The user's own switch wins; otherwise the
// proxy is on by default for outside apps, and off for the OS's own built-in apps
// (local pages served from Figure OS itself) so they keep working untouched.
function isAppProxied(id, dat) {
    if (APP_PROXY[id] === true) return true;
    if (APP_PROXY[id] === false) return false;
    var rawPath = (dat && dat.path) || '';
    if (!rawPath || rawPath.startsWith('data:')) return false;
    var isBuiltIn = (dat.internal || dat.isLocal || id === 'figure-cloud' || rawPath.startsWith('script/'));
    return !isBuiltIn;
}

function computeAppFrameSrc(id, dat) {
    var rawPath = (dat && dat.path) || '';
    if (!rawPath || rawPath.startsWith('data:')) return rawPath;
    var directPath = (dat.internal || dat.isLocal || id === 'figure-cloud' || rawPath.startsWith('script/')) ? rawPath : Hubertproxywrapurlnn(rawPath);
    if (isAppProxied(id, dat)) {
        try { return FIGURE_PROXY + '?url=' + encodeURIComponent(new URL(rawPath, location.href).href); } catch (e) { return directPath; }
    }
    return directPath;
}

function hexToRgba(hex, alpha) {
    if (!hex) return `rgba(10, 12, 16, ${alpha !== undefined ? alpha : 0.6})`;
    let clean = hex.replace('#', '');
    if (clean.length === 3) {
        clean = clean.split('').map(c => c + c).join('');
    }
    let r = parseInt(clean.substring(0, 2), 16) || 10;
    let g = parseInt(clean.substring(2, 4), 16) || 12;
    let b = parseInt(clean.substring(4, 6), 16) || 16;
    let a = alpha !== undefined ? alpha : 0.6;
    return `rgba(${r}, ${g}, ${b}, ${a})`;
}

var APPS = {
    'figure-cloud': {title: 'Figure Cloud', path: 'script/Apps/FigureCloud/index.html', icon: 'script/Apps/FigureCloud/Cloud.jpg', pinned: false, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: false},
    'cine': {title: 'Figure HUB', path: 'script/Apps/Cine/index.html', icon: 'script/Apps/Cine/Netflix.png', pinned: true, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: false},
    'term': {title: 'Spotify', path: 'https://spotify.com', icon: 'https://cdn.pixabay.com/photo/2016/10/22/00/15/spotify-1759471_1280.jpg', pinned: true, FULlscreen: false, Detelable: false, isLocal: true, isOverFPS: false, isWeb: false},
    'files': {title: 'Games', path: 'script/Apps/Ps5/index.html', icon: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSDLgNtpHiemRWYu4XGNOIJD8VZ8Q-HQBoxefna7Zm6jA&s=10', pinned: true, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: false},
    'web': {title: 'Figure Web', path: 'script/Apps/Web/index.html', icon: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSeD89ZcX5W1FBtal7RerasT27q-OmZqnBixQ&s', pinned: true, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: true},
    'dihcord': {title: 'Cherry Message', path: 'script/Apps/Discordd/index.html', icon: 'https://support.apple.com/content/dam/edam/applecare/images/en_US/psp_heros/mini-hero-messages.png', pinned: true, FULlscreen: false, Detelable: false, isLocal: true, isOverFPS: false, isWeb: false},
    'settings': {title: 'Settings', path: 'script/Apps/Settings/index.html', icon: 'https://cdn.iconscout.com/icon/free/png-256/free-apple-settings-icon-svg-download-png-493162.png', pinned: true, FULlscreen: false, Detelable: false, isLocal: true, isOverFPS: false, isWeb: false},
    'discord': {title: 'Discord', path: 'https://discord.com/login', icon: 'https://uxwing.com/wp-content/themes/uxwing/download/brands-and-social-media/discord-square-color-icon.png', pinned: false, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: true},
    'roblox': {title: 'Roblox', path: 'script/Apps/Roblox/index.html', icon: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS9KvNyFWMg_bjo_q_1IVLKFWbfCeonn2qDow&s', pinned: false, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: true},
    'android': {title: 'Android', path: 'script/Apps/Android/index.html', icon: 'https://uxwing.com/wp-content/themes/uxwing/download/brands-and-social-media/android-icon.png', pinned: false, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: false},
    'ciniai': {title: 'AI', path: 'script/Apps/Cini/index.html', icon: 'https://play-lh.googleusercontent.com/UsDg3CeyrIMYmalXOUTqABbZR0a7PuKH2uuwxOPa7qFqKATtsE46x2gsGkywcOmyrplR0G_Ca9XqX0IRq9Idtg', pinned: false, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: false},
    'VM': {title: 'Virtual Machine', path: 'script/Apps/VM/index.html', icon: 'https://img.icons8.com/pulsar-gradient/1200/virtual-machine.jpg', pinned: false, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: false},
    'crunchyroll': {title: 'Crunchyroll', path: 'script/Apps/Crunchy/index.html', icon: 'https://sm.ign.com/ign_nordic/cover/c/crunchyrol/crunchyroll_ny5n.jpg', pinned: false, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: true},
    'figTUBE': {title: 'FigTube', path: 'script/Apps/FigTube/index.html', icon: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT_2sUcQd6a_77x9_VV7L6qT54hHngMIPNo883NM--HXQ&s=10', pinned: false, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: true},
    'airDrop': {title: 'Airdrop', path: 'script/Apps/Airdrop/index.html', icon: 'https://upload.wikimedia.org/wikipedia/commons/5/53/Airdrop_logo_2025.png', pinned: true, FULlscreen: false, Detelable: false, isLocal: true, isOverFPS: false, isWeb: false},
    'appstore': {title: 'App Store', path: 'script/Apps/AppStore/index.html', icon: 'https://upload.wikimedia.org/wikipedia/commons/6/67/App_Store_%28iOS%29.svg', pinned: true, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: false},
    'widgets': {title: 'Widgets', path: 'script/Apps/Wigets/index.html', icon: 'https://play-lh.googleusercontent.com/DjEnBl-JJadSqeTqgZP4B9cFHtPt3KXGKzDeiQpU4kALp0dL-to-05jcIXhpFKURMJ_K0cCQllWXGjx-j8ssTA', pinned: true, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: true, isWeb: false},
    'geforce-now': {title: 'GeForce NOW', path: 'script/Apps/Shortcuts/open.html?url=https%3A%2F%2Fplay.geforcenow.com%2F&name=GeForce%20NOW&mode=tab', icon: 'https://www.google.com/s2/favicons?domain=play.geforcenow.com&sz=256', pinned: false, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: false, isWeb: true},
    'terraria': {title: 'Terraria', path: 'https://playterraria.lol/', icon: 'https://terraria.wiki.gg/images/App_icon_Terraria%2B.png?1b1f80', pinned: false, FULlscreen: true, Detelable: false, isLocal: true, isOverFPS: true, isWeb: false}, 
};

var removedLegacyApps = ['Geforce', 'Fortnite', 'RocketL', 'Xbox'];

var HIDDEN_INTERNAL_APPS = {
    'figurex': {title: 'FigureX', path: 'https://example.com', icon: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRknRQh-WRK4F75YB3EAlfrsqAk66Xjn45sBg&s', pinned: false, FULlscreen: true, Detelable: false, isLocal: false, isOverFPS: false, isWeb: true}
};

var THIRD_PARTY_APPS = {};
try {
    THIRD_PARTY_APPS = JSON.parse(localStorage.getItem('figure_3rd_party_apps')) || {};
} catch(e) {
    THIRD_PARTY_APPS = {};
}

// Open an already-installed Blooket Hacks in its own tab instead of through a proxy or a blocked frame.
// Blooket's site refuses to be shown inside another page, and its sign-in breaks through a proxy.
(function () {
    let app = THIRD_PARTY_APPS['blooket_hacks'];
    let tabPath = 'script/Apps/Shortcuts/open.html?url=https%3A%2F%2Fblooketbot.schoolcheats.net%2F&name=Blooket%20Hacks&mode=tab';
    if (app && app.path !== tabPath && /schoolcheats\.net/.test(app.path || '')) {
        app.path = tabPath;
        try { localStorage.setItem('figure_3rd_party_apps', JSON.stringify(THIRD_PARTY_APPS)); } catch (e) {}
    }
})();

// Point Minecraft apps installed from the old App Store listing at the new launcher (Horizon 26.3).
(function () {
    let moved = false;
    let mcFixes = {
        'minecraft_beta': {from: 'https://eaglercraft-26-2-client.u2471966200.workers.dev', path: 'script/Apps/Minecraft/index.html?play=horizon', title: 'Minecraft Horizon 26.3 (BETA)'},
        'minecraft_launcher': {from: 'https://redflamz.github.io/Eaglercraft-Launcher/', path: 'script/Apps/Minecraft/index.html', title: null}
    };
    for (let id in mcFixes) {
        let app = THIRD_PARTY_APPS[id];
        if (app && app.path === mcFixes[id].from) {
            app.path = mcFixes[id].path;
            if (mcFixes[id].title) app.title = mcFixes[id].title;
            moved = true;
        }
    }
    if (moved) {
        try { localStorage.setItem('figure_3rd_party_apps', JSON.stringify(THIRD_PARTY_APPS)); } catch(e) {}
    }
})();

for (let id in THIRD_PARTY_APPS) {
    if (id !== 'figure-cloud' && id !== 'figurex' && !removedLegacyApps.includes(id)) {
        APPS[id] = THIRD_PARTY_APPS[id];
    }
}

var dockOrder = [];
var savedDockOrder = null;
try {
    savedDockOrder = localStorage.getItem('figure_dock_order');
} catch(e) {}

if (savedDockOrder) {
    try {
        dockOrder = JSON.parse(savedDockOrder).filter(k => k !== 'figure-cloud' && k !== 'figurex' && !removedLegacyApps.includes(k));
    } catch(e) {
        dockOrder = [];
    }
} else {
    for (let k in APPS) {
        if (APPS[k].pinned && k !== 'figure-cloud' && k !== 'figurex') dockOrder.push(k);
    }
}

var sPins = null;
try {
    sPins = localStorage.getItem('figure_pins');
} catch(e) {}

if(sPins) {
    try {
        let p = JSON.parse(sPins);
        for(let k in p) { 
            if(APPS[k] && k !== 'figure-cloud' && k !== 'figurex' && !removedLegacyApps.includes(k)) APPS[k].pinned = p[k]; 
        }
    } catch(e) {}
}

function syncPins() {
    let o = {};
    for(let k in APPS) {
        if (k !== 'figure-cloud' && k !== 'figurex' && !removedLegacyApps.includes(k)) o[k] = APPS[k].pinned;
    }
    try {
        localStorage.setItem('figure_pins', JSON.stringify(o));
        localStorage.setItem('figure_dock_order', JSON.stringify(dockOrder.filter(k => k !== 'figure-cloud' && k !== 'figurex' && !removedLegacyApps.includes(k))));
        localStorage.setItem('figure_3rd_party_apps', JSON.stringify(THIRD_PARTY_APPS));
    } catch(err) {}
    Huberttriggerautosaveindicator();
    Hubertdeepdatasavenn();
}

var mutedApps = {};
try {
    mutedApps = JSON.parse(localStorage.getItem('figure_muted_apps')) || {};
} catch(e) {}

function Huberttoggleappmutenn(appId) {
    mutedApps[appId] = !mutedApps[appId];
    try {
        localStorage.setItem('figure_muted_apps', JSON.stringify(mutedApps));
    } catch(e) {}
    Hubertbroadcastsettingsupdatee();
}

function ensureAppleSvgMask() {
    if (!document.getElementById('appleIosMask')) {
        let svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.id = 'appleIosMaskSvg';
        svg.setAttribute('width', '0');
        svg.setAttribute('height', '0');
        svg.style.position = 'absolute';
        svg.style.pointerEvents = 'none';
        svg.innerHTML = `
            <defs>
              <mask id="appleIosMask" maskUnits="objectBoundingBox" maskContentUnits="objectBoundingBox">
                <rect width="1" height="1" fill="black" />
                <circle cx="0.5" cy="0.5" r="0.22" stroke="white" stroke-width="0.04" fill="none" />
                <path id="svgPiePath" d="" fill="white" />
              </mask>
            </defs>
        `;
        document.body.appendChild(svg);
    }
}

var androidInstallInterval = null;
var currentInstalledAppId = null;

window.Hubertinstallappnn = function(appData, callback) {
    if (!appData || !appData.id || !appData.title || !appData.path) {
        Hubertshownotiieee("Installation Error", "Invalid app data provided.", "appstore");
        return;
    }
    
    let id = appData.id;
    currentInstalledAppId = id;
    let shouldPin = appData.pinned !== undefined ? appData.pinned : false;
    
    let currentPinnedCount = dockOrder.filter(k => (APPS[k] && APPS[k].pinned) || k.startsWith('folder_')).length;
    if (shouldPin && currentPinnedCount >= 10) {
        shouldPin = false;
    }
    
    let newApp = {
        title: appData.title,
        path: appData.path,
        icon: appData.icon || 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png',
        pinned: shouldPin,
        FULlscreen: appData.FULlscreen !== undefined ? appData.FULlscreen : true,
        Detelable: true,
        is3rdParty: true,
        isOverFPS: appData.isOverFPS !== undefined ? appData.isOverFPS : false,
        isWeb: appData.isWeb !== undefined ? appData.isWeb : false,
        perms: appData.perms || ['css', 'js', 'wallpaper', 'widget', 'theme']
    };
    
    THIRD_PARTY_APPS[id] = newApp;
    APPS[id] = newApp;
    if (newApp.pinned && !dockOrder.includes(id)) dockOrder.push(id);
    syncPins();
    renderUI();
    loadDesktop();
    Hubertbroadcastsettingsupdatee();
    
    let modal = document.getElementById('android-install-modal');
    let iconEl = document.getElementById('android-install-icon');
    let titleEl = document.getElementById('android-install-title');
    let statusEl = document.getElementById('android-install-status');
    let fillEl = document.getElementById('android-install-progress');
    let percentEl = document.getElementById('android-install-percent');
    let cancelBtn = document.getElementById('android-install-cancel-btn');
    let doneActions = document.getElementById('android-install-done-actions');
    
    if (iconEl) iconEl.src = newApp.icon;
    if (titleEl) titleEl.innerText = newApp.title;
    if (statusEl) statusEl.innerText = "Extracting package...";
    if (fillEl) fillEl.style.width = '0%';
    if (percentEl) percentEl.innerText = '0%';
    if (cancelBtn) {
        cancelBtn.style.display = 'inline-block';
        cancelBtn.classList.remove('android-btn-disabled');
        cancelBtn.removeAttribute('disabled');
    }
    if (doneActions) doneActions.style.display = 'none';
    
    if (modal) {
        modal.style.display = 'flex';
        setTimeout(() => modal.classList.add('show-modal'), 10);
    }
    
    let progress = 0;
    if (androidInstallInterval) clearInterval(androidInstallInterval);
    
    androidInstallInterval = setInterval(() => {
        progress += Math.floor(Math.random() * 6) + 4;
        if (progress > 100) progress = 100;
        
        if (fillEl) fillEl.style.width = progress + '%';
        if (percentEl) percentEl.innerText = progress + '%';
        
        if (progress > 25 && progress < 70 && statusEl) {
            statusEl.innerText = "Installing application...";
        } else if (progress >= 70 && progress < 100 && statusEl) {
            statusEl.innerText = "Finishing setup...";
        }
        
        if (progress >= 85 && cancelBtn) {
            cancelBtn.classList.add('android-btn-disabled');
            cancelBtn.setAttribute('disabled', 'true');
        }
        
        if (progress >= 100) {
            clearInterval(androidInstallInterval);
            if (statusEl) statusEl.innerText = "Application Installed.";
            if (cancelBtn) cancelBtn.style.display = 'none';
            if (doneActions) doneActions.style.display = 'flex';
            Hubertshownotiieee("App Installed", appData.title + " is ready to use.", id);
            if (callback && typeof callback === 'function') callback(newApp);
        }
    }, 80);
};

window.Hubertcancelandroidinstallnn = function() {
    if (androidInstallInterval) clearInterval(androidInstallInterval);
    Hubertcloseandroidinstallmodalnn();
};

window.Hubertcloseandroidinstallmodalnn = function() {
    let modal = document.getElementById('android-install-modal');
    if (modal) {
        modal.classList.remove('show-modal');
        setTimeout(() => modal.style.display = 'none', 300);
    }
};

window.Hubertopenandroidinstalledappnn = function() {
    Hubertcloseandroidinstallmodalnn();
    if (currentInstalledAppId) {
        toggleApp(currentInstalledAppId);
    }
};

window.Hubertdeleteappnn = function(appId) {
    let app = APPS[appId];
    if (!app) return;
    
    if (app.Detelable === false) {
        Hubertshownotiieee("System Protected", app.title + " is a core app and cannot be deleted.", "settings");
        return;
    }
    
    let appElements = document.querySelectorAll(`[data-id="${appId}"]`);
    appElements.forEach(el => el.classList.add('app-uninstalling'));
    
    setTimeout(() => {
        closeWindow(appId);
        
        if (THIRD_PARTY_APPS[appId]) delete THIRD_PARTY_APPS[appId];
        delete APPS[appId];
        
        dockOrder = dockOrder.filter(k => k !== appId);
        
        desktopLayout = desktopLayout.filter(item => {
            if (item.type === 'app' && item.id === appId) return false;
            if (item.type === 'folder' && item.apps) {
                item.apps = item.apps.filter(aKey => aKey !== appId);
                return item.apps.length > 0;
            }
            return true;
        });
        
        syncPins();
        saveDesktop();
        renderUI();
        Hubertbroadcastsettingsupdatee();
        
        Hubertshownotiieee("App Uninstalled", app.title + " has been removed.", "settings");
    }, 450);
};

var wallpaperRegistry = {
    "Default": {id: "Default", name: "Slate Skeleton", url: "Videos/default.mp4", locked: false},
    "green": {id: "green", name: "Green Core", url: "Videos/green.mp4", locked: false},
    "33A56": {id: "hunt_trait", name: "Dark Hunter", url: "Videos/33A56.mp4", locked: false},
    "45E33": {id: "45E33", name: "Grid System", url: "Videos/45E33.mp4", locked: false},
    "55Cine": {id: "55Cine", name: "Figure 55", url: "Videos/55Cine.PNG", locked: false},
    "99Med": {id: "99Med", name: "Media Space", url: "Videos/99Med.mp4", locked: false},
    "Brother": {id: "Brother", name: "Dynamic Shadow", url: "Videos/Brother.mp4", locked: false},
    "F-1": {id: "F-1", name: "Apex Circuit", url: "Videos/F-1.mp4", locked: false},
    "Gojo-Sukuna": {id: "Gojo-Sukuna", name: "Limitless Duel", url: "Videos/Gojo-Sukuna.mp4", locked: false},
    "Hunt": {id: "Hunt", name: "Bayou Core", url: "Videos/Hunt.mp4", locked: false},
    "Minecraft01": {id: "Minecraft01", name: "World Gen Alpha", url: "Videos/Minecraft01.mp4", locked: false},
    "Minecraft02": {id: "Minecraft02", name: "World Gen Beta", url: "Videos/Minecraft02.mp4", locked: false},
    "Minecraft03": {id: "Minecraft03", name: "World Gen Gamma", url: "Videos/Minecraft03.mp4", locked: false},
    "Monkey": {id: "Monkey", name: "Neon Simian", url: "Videos/Monkey.mp4", locked: false},
    "Skello": {id: "Skello", name: "Bone Structure", url: "Videos/Skello.MP4", locked: false},
    "SnowFox": {id: "SnowFox", name: "Frost Fox", url: "Videos/SnowFox.mp4", locked: false},
    "Supra": {id: "Supra", name: "Turbo Slide", url: "Videos/Supra.PNG", locked: false},
    "Yuji52": {id: "Yuji52", name: "Cursed Core", url: "Videos/Yuji52.mp4", locked: false},
    "sukuna-fire": {id: "sukuna-fire", name: "Fire Manifest", url: "Videos/sukuna-fire.mp4", locked: false},
    "vagabond-path-of-blades": {id: "vagabond-path-of-blades", name: "Path of Blades", url: "Videos/vagabond-path-of-blades.mp4", locked: false},
    "hunt-showdown-rise-up-dead-man": {id: "hunt-showdown-rise-up-dead-man", name: "Rise Up Dead Man", url: "Videos/hunt-showdown-rise-up-dead-man.mp4", locked: false},
    "silver-surfer-lone-drifter": {id: "silver-surfer-lone-drifter", name: "Lone Drifter", url: "Videos/silver-surfer-lone-drifter.mp4", locked: false},
    "silver-surfer-eternal-drift": {id: "silver-surfer-eternal-drift", name: "Eternal Drift", url: "Videos/silver-surfer-eternal-drift.mp4", locked: false},
    "monochrome-daydreams": {id: "monochrome-daydreams", name: "Monochrome Daydreams", url: "Videos/monochrome-daydreams.mp4", locked: false},
    "mahoraga-wheel-of-adaptation": {id: "mahoraga-wheel-of-adaptation", name: "Wheel of Adaptation", url: "Videos/mahoraga-wheel-of-adaptation.mp4", locked: false},
    "mahoraga-behind-megumi": {id: "mahoraga-behind-megumi", name: "Looming Shadow", url: "Videos/mahoraga-behind-megumi.mp4", locked: false},
    "minecraft-earth": {id: "minecraft-earth", name: "Minecraft Earth", url: "Videos/minecraft-earth.mp4", locked: false},
    "fishing-frogs": {id: "fishing-frogs", name: "Fishing Frogs", url: "Videos/fishing-frogs.mp4", locked: false},
    "the-quintessential-quintuplets": {id: "the-quintessential-quintuplets", name: "The Quintessential Quintuplets", url: "Videos/the-quintessential-quintuplets.mp4", locked: false},
    "angles": {id: "the-Angels", name: "The Angels", url: "Videos/Cloud-Angel.mp4", locked: false},
};

var customWallpapers = {};
try {
    customWallpapers = JSON.parse(localStorage.getItem('figure_custom_wallpapers')) || {};
} catch(e) {}

for (let k in customWallpapers) {
    wallpaperRegistry[k] = customWallpapers[k];
}

function saveCustomWallpaper(key, wallObj) {
    if (!key || !wallObj) return;
    customWallpapers[key] = wallObj;
    try {
        localStorage.setItem('figure_custom_wallpapers', JSON.stringify(customWallpapers));
    } catch(e) {}
}

function getAbsoluteMediaUrl(url) {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) {
        return url;
    }
    let baseOrigin = window.location.origin + window.location.pathname.replace('index.html', '');
    if (url.startsWith('/')) {
        return window.location.origin + url;
    }
    return baseOrigin + url;
}

var sysConfig = {};
try {
    sysConfig = JSON.parse(localStorage.getItem('figure_sys_config')) || {};
} catch(e) {}

var initialFosState = {};
try {
    initialFosState = JSON.parse(localStorage.getItem('figure_os_step1_v8')) || {};
} catch(e) {}

if(sysConfig.optBg === undefined) sysConfig.optBg = false;
if(sysConfig.shortBoot === undefined) sysConfig.shortBoot = false;
if(sysConfig.wpLoop === undefined) sysConfig.wpLoop = true;
if(sysConfig.idleLock === undefined) sysConfig.idleLock = false; 
if(sysConfig.idleLockDuration === undefined) sysConfig.idleLockDuration = 60;
if(sysConfig.redirectConfirm === undefined) sysConfig.redirectConfirm = false; 
if(sysConfig.barDesign === undefined) sysConfig.barDesign = 'glass';
if(sysConfig.lockLayout === undefined) sysConfig.lockLayout = initialFosState.lockMode || 'sddm';
if(sysConfig.barOrient === undefined) sysConfig.barOrient = 'bottom';
if(sysConfig.dayHeaderPos === undefined) sysConfig.dayHeaderPos = 'center';
if(sysConfig.themeId === undefined) sysConfig.themeId = initialFosState.theme || 'obsidian';
if(sysConfig.themeExclude === undefined) sysConfig.themeExclude = { text: false, dock: false, accents: false };
if(sysConfig.dockTexture === undefined) sysConfig.dockTexture = 'none';
if(sysConfig.hideSidebar === undefined) sysConfig.hideSidebar = false;
if(sysConfig.showRecentDockApps === undefined) sysConfig.showRecentDockApps = true;
if(sysConfig.interactiveBg === undefined) sysConfig.interactiveBg = 'none';
if(sysConfig.performanceMode === undefined) sysConfig.performanceMode = false;
if(sysConfig.use24h === undefined) sysConfig.use24h = (typeof initialFosState.use24h === 'boolean') ? initialFosState.use24h : false;
if(!sysConfig.sysFont) sysConfig.sysFont = 'Rajdhani';
if(!sysConfig.panicKey) sysConfig.panicKey = '`';
if(!sysConfig.homeWallpaper) sysConfig.homeWallpaper = 'Default';
if(!sysConfig.lockWallpaper) sysConfig.lockWallpaper = 'green';
if(!sysConfig.cloak) sysConfig.cloak = 'none';

var unlockedWallpapers = ['Default', 'green', '45E33'];
try {
    unlockedWallpapers = JSON.parse(localStorage.getItem('figure_unlocked_wp')) || ['Default', 'green', '45E33'];
} catch(e) {}

var customWidgets = { desktop: [], lock: [], dock: null };
try {
    customWidgets = JSON.parse(localStorage.getItem('figure_custom_widgets')) || { desktop: [], lock: [], dock: null };
} catch(e) {}

function saveWidgets() {
    try {
        localStorage.setItem('figure_custom_widgets', JSON.stringify(customWidgets));
    } catch(e) {}
    Hubertrenderwidgetsnn();
}

function Huberttriggerautosaveindicator() {
    let ind = document.getElementById('autosave-indicator');
    if (!ind) return;
    ind.classList.add('saving-active');
    setTimeout(() => {
        ind.classList.remove('saving-active');
    }, 1200);
}

function Hubertdeepdatasavenn() {
    let payload = Hubertgetfullsystemstateee();
    try {
        let req = indexedDB.open('figure_os_deep_db', 1);
        req.onupgradeneeded = function(e) {
            let db = e.target.result;
            if (!db.objectStoreNames.contains('sys_store')) {
                db.createObjectStore('sys_store');
            }
        };
        req.onsuccess = function(e) {
            let db = e.target.result;
            let tx = db.transaction('sys_store', 'readwrite');
            tx.objectStore('sys_store').put(payload, 'primary_state');
        };
    } catch(e) {}
}

window.updateSysSetting = function(k, v) {
    sysConfig[k] = v;
    try {
        localStorage.setItem('figure_sys_config', JSON.stringify(sysConfig));
    } catch(e) {}
    if(k === 'pcName') {
        try { localStorage.setItem('figure_pc_name', v); } catch(e) {}
    }
    if(k === 'use24h') {
        try {
            let rawFos = localStorage.getItem('figure_os_step1_v8');
            let fosObj = rawFos ? JSON.parse(rawFos) : {};
            fosObj.use24h = !!v;
            localStorage.setItem('figure_os_step1_v8', JSON.stringify(fosObj));
        } catch(e) {}
        if (window.FOSLock && window.FOSLock.syncFromStorage) window.FOSLock.syncFromStorage();
        updateClock();
    }
    if(k === 'homeWallpaper' || k === 'lockWallpaper') {
        if(wallpaperRegistry[v]) {
            saveCustomWallpaper(v, wallpaperRegistry[v]);
        }
    }
    if(k === 'optBg' || k === 'performanceMode') {
        if(k === 'performanceMode' && !v) {
            sysConfig.interactiveBg = 'none';
            setInteractiveBgMode('none');
        }
        applyPerformanceWallpaperState();
    }
    if(k === 'wpLoop') updateWallpaperLoop();
    if(k === 'sysFont') applySystemFont();
    if(k === 'themeId' || k === 'themeExclude') {
        if (k === 'themeId') {
            try {
                let rawFos = localStorage.getItem('figure_os_step1_v8');
                let fosObj = rawFos ? JSON.parse(rawFos) : {};
                let tMap = { obsidian: 'obsidian', monochrome: 'obsidian', gold: 'gold', solar: 'gold', moss: 'moss', matrix: 'moss', crimson: 'crimson', sandstone: 'sandstone', nord: 'obsidian', cyber: 'obsidian' };
                if (tMap[v]) fosObj.theme = tMap[v];
                localStorage.setItem('figure_os_step1_v8', JSON.stringify(fosObj));
            } catch(e) {}
        }
        applyThemeMode();
        if (window.FOSLock && window.FOSLock.syncFromStorage) window.FOSLock.syncFromStorage();
    }
    if(k === 'dockTexture') applyDockTexture();
    if(k === 'hideSidebar') Hubertapplysidebarvisibility();
    if(k === 'barOrient') Hubertdockpositionnn(v);
    if(k === 'lockLayout') Hubertcustomstyleee('lockLayout', v);
    if(k === 'barDesign' || k === 'dockColor' || k === 'dockAlpha' || k === 'dockBgUrl' || k === 'windowsTaskbarMode') applyDockStyles();
    if(k === 'dayHeaderPos' || k === 'dayHeaderX' || k === 'dayHeaderY') applyDayHeaderPlacement();
    if(k === 'showRecentDockApps') renderUI();
    if(k === 'interactiveBg') setInteractiveBgMode(v);
    if(k === 'cloak') updateCloak(v);
    Huberttriggerautosaveindicator();
    Hubertdeepdatasavenn();
    Hubertbroadcastsettingsupdatee();
};

function applyThemeMode() {
    let tId = sysConfig.themeId || 'monochrome';
    let ex = sysConfig.themeExclude || { text: false, dock: false, accents: false };
    
    document.body.classList.remove('theme-monochrome', 'theme-obsidian', 'theme-gold', 'theme-moss', 'theme-sandstone', 'theme-nord', 'theme-cyber', 'theme-matrix', 'theme-solar', 'theme-crimson');
    document.body.classList.add('theme-' + tId);
    
    document.body.classList.toggle('exclude-text-theme', !!ex.text);
    document.body.classList.toggle('exclude-dock-theme', !!ex.dock);
    document.body.classList.toggle('exclude-accent-theme', !!ex.accents);

    let lockScr = document.getElementById('lock-screen');
    if (lockScr) {
        let tMap = { obsidian: 'obsidian', monochrome: 'obsidian', gold: 'gold', solar: 'gold', moss: 'moss', matrix: 'moss', crimson: 'crimson', sandstone: 'sandstone', nord: 'obsidian', cyber: 'obsidian' };
        lockScr.setAttribute('data-theme', tMap[tId] || 'obsidian');
    }
}

function applyDockTexture() {
    let dc = document.getElementById('dock-container');
    let dw = document.getElementById('dock-wrapper');
    if (!dc || !dw) return;
    
    let tex = sysConfig.dockTexture || 'none';
    dc.classList.remove('dock-reactive', 'dock-carbon', 'dock-frosted');
    dw.classList.remove('dock-jelly');
    
    if (tex === 'reactive') dc.classList.add('dock-reactive');
    if (tex === 'jelly') dw.classList.add('dock-jelly');
    if (tex === 'carbon') dc.classList.add('dock-carbon');
    if (tex === 'frosted') dc.classList.add('dock-frosted');
}

window.Hubertapplysidebarvisibility = function() {
    let sb = document.getElementById('right-sidebar');
    let isHidden = !!sysConfig.hideSidebar;
    if (sb) {
        sb.classList.toggle('sidebar-hidden', isHidden);
    }
    document.body.classList.toggle('sidebar-hidden-mode', isHidden);
    let ctxItem = document.getElementById('ctx-toggle-sidebar');
    if (ctxItem) {
        ctxItem.innerHTML = isHidden ? '<i class="fas fa-columns"></i> Show Sidebar' : '<i class="fas fa-columns"></i> Hide Sidebar';
    }
};

window.Huberttogglesidebarvisiblenn = function() {
    let nowHidden = !sysConfig.hideSidebar;
    window.updateSysSetting('hideSidebar', nowHidden);
    hideAllCtx();
};

window.openSidebarCtx = function(e) {
    e.preventDefault(); e.stopPropagation();
    hideAllCtx();
    let m = document.getElementById('sidebar-context-menu');
    let act = document.getElementById('ctx-sidebar-action');
    if (m && act) {
        act.innerHTML = '<i class="fas fa-eye-slash"></i> Hide Media & Games';
        m.style.display = 'block';
        m.style.left = Math.min(e.pageX, window.innerWidth - 180) + 'px';
        m.style.top = Math.min(e.pageY, window.innerHeight - 80) + 'px';
    }
};

window.openSidebarEdgeCtx = function(e) {
    e.preventDefault(); e.stopPropagation();
    hideAllCtx();
    let m = document.getElementById('sidebar-context-menu');
    let act = document.getElementById('ctx-sidebar-action');
    if (m && act) {
        act.innerHTML = '<i class="fas fa-eye"></i> Show Media & Games';
        m.style.display = 'block';
        m.style.left = Math.min(e.pageX - 170, window.innerWidth - 180) + 'px';
        m.style.top = Math.min(e.pageY, window.innerHeight - 80) + 'px';
    }
};

function applySystemFont() {
    let fontName = sysConfig.sysFont || 'Rajdhani';
    let cleanFont = fontName.trim();
    
    let fontLink = document.getElementById('dynamic-google-font');
    if (!fontLink) {
        fontLink = document.createElement('link');
        fontLink.id = 'dynamic-google-font';
        fontLink.rel = 'stylesheet';
        document.head.appendChild(fontLink);
    }
    fontLink.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(cleanFont.replace(/\s+/g, '+'))}:wght@400;500;600;700;800&display=swap`;

    document.documentElement.style.setProperty('--font-main', `'${cleanFont}', sans-serif`);
    
    let overrideStyle = document.getElementById('os-font-main-rule');
    if (!overrideStyle) {
        overrideStyle = document.createElement('style');
        overrideStyle.id = 'os-font-main-rule';
        document.head.appendChild(overrideStyle);
    }
    overrideStyle.textContent = `
        body, .d-label, .win-title, .ctx-item, .hud-time, .taskbar-app-label, #windows-layer input, #windows-layer button, #app-drawer input, #wallpaper-menu input, #desktop-context-menu, #dock-ctx-menu {
            font-family: '${cleanFont}', sans-serif !important;
        }
        .electro-font, #lbl-day {
            font-family: 'Electroharmonix', 'Azonix', 'Orbitron', sans-serif !important;
        }
        .boot-logo {
            font-family: 'Azonix', 'Orbitron', sans-serif !important;
        }
    `;
}

function applyDockStyles() {
    let dc = document.getElementById('dock-container');
    let dw = document.getElementById('dock-wrapper');
    if (!dc || !dw) return;

    let isTaskbar = sysConfig.windowsTaskbarMode || false;
    let barDesign = sysConfig.barDesign || 'glass';
    let dockColor = sysConfig.dockColor || localStorage.getItem('figure_dock_color_pref') || '#08090b';
    let dockAlpha = sysConfig.dockAlpha !== undefined ? sysConfig.dockAlpha : (localStorage.getItem('figure_dock_alpha_pref') !== null ? parseFloat(localStorage.getItem('figure_dock_alpha_pref')) : 0.6);
    let dockBg = sysConfig.dockBgUrl || localStorage.getItem('figure_dock_bg_pref') || '';

    let dynamicDockTag = document.getElementById('dynamic-os-dock-style');
    if (!dynamicDockTag) {
        dynamicDockTag = document.createElement('style');
        dynamicDockTag.id = 'dynamic-os-dock-style';
        document.head.appendChild(dynamicDockTag);
    }

    let orient = sysConfig.barOrient || 'bottom';

    if (isTaskbar) {
        dw.classList.remove('dock-wrap-top', 'dock-wrap-left', 'dock-wrap-right');
        dw.classList.add('dock-wrap-bottom', 'taskbar-mode');
        dc.className = 'dock-bottom taskbar-mode';
        
        dynamicDockTag.textContent = `
            #dock-wrapper.taskbar-mode {
                bottom: 0 !important;
                left: 0 !important;
                right: 0 !important;
                top: auto !important;
                width: 100vw !important;
                height: 48px !important;
                border-radius: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
            }
            #dock-wrapper.taskbar-mode:not(.dock-hidden) {
                transform: none !important;
            }
            #dock-container.taskbar-mode {
                width: 100vw !important;
                height: 48px !important;
                border-radius: 0 !important;
                justify-content: flex-start !important;
                padding: 0 16px !important;
                border-left: none !important;
                border-right: none !important;
                border-bottom: none !important;
                border-top: 1px solid rgba(255, 255, 255, 0.08) !important;
            }
            #fps-counter-wrapper {
                bottom: 56px !important;
            }
        `;
    } else {
        dw.className = 'dock-wrap-' + orient + (dw.classList.contains('dock-hidden') ? ' dock-hidden' : '');
        dc.className = 'dock-' + orient;
        dynamicDockTag.textContent = '';
    }

    let rgbaColor = hexToRgba(dockColor, dockAlpha);
    if (barDesign === 'invisible') {
        dc.style.backgroundColor = 'transparent';
        dc.style.borderColor = 'transparent';
        dc.style.backgroundImage = 'none';
    } else if (dockBg) {
        dc.style.background = `linear-gradient(rgba(10, 12, 16, ${1 - dockAlpha}), rgba(10, 12, 16, ${1 - dockAlpha})), url('${dockBg}')`;
        dc.style.backgroundSize = 'cover';
        dc.style.backgroundPosition = 'center';
    } else {
        dc.style.backgroundColor = rgbaColor;
        dc.style.backgroundImage = 'none';
        dc.style.borderColor = 'rgba(255, 255, 255, 0.08)';
    }

    applyDockTexture();
    updateTaskbarSpotifyVisibility();
}

function applyDayHeaderPlacement() {
    let hud = document.getElementById('hud-top');
    if (!hud) return;

    let val = sysConfig.dayHeaderPos || 'center';
    hud.classList.remove('pos-left', 'pos-right', 'pos-hidden');
    if (val !== 'center') hud.classList.add('pos-' + val);

    let savedX = sysConfig.dayHeaderX !== undefined ? sysConfig.dayHeaderX : localStorage.getItem('figure_day_x');
    let savedY = sysConfig.dayHeaderY !== undefined ? sysConfig.dayHeaderY : localStorage.getItem('figure_day_y');

    if (savedX !== null && savedX !== undefined && val !== 'hidden') {
        hud.style.left = savedX + '%';
        hud.style.transform = 'translateX(-50%)';
        hud.style.right = 'auto';
    }
    if (savedY !== null && savedY !== undefined && val !== 'hidden') {
        hud.style.top = savedY + 'px';
    }
}

function applySystemSettings() {
    applySystemFont();
    applyThemeMode();
    applyDockStyles();
    applyDayHeaderPlacement();
    applyCloak();
    applyPerformanceWallpaperState();
    Hubertapplysidebarvisibility();
    setInteractiveBgMode(sysConfig.performanceMode ? (sysConfig.interactiveBg || 'none') : 'none');
    Hubertcustomstyleee('lockLayout', sysConfig.lockLayout || 'sddm');
}

function applyPerformanceWallpaperState() {
    let isPerf = sysConfig.performanceMode || false;
    let bV = document.getElementById('bg-video');
    let lV = document.getElementById('lock-video');
    let canvas = document.getElementById('interactive-bg-canvas');
    if (isPerf) {
        if (bV) { bV.pause(); bV.style.display = 'none'; }
        if (lV) { lV.pause(); lV.style.display = 'none'; }
        if (sysConfig.interactiveBg && sysConfig.interactiveBg !== 'none') {
            setInteractiveBgMode(sysConfig.interactiveBg);
        }
    } else {
        setInteractiveBgMode('none');
        if (canvas) {
            canvas.style.display = 'none';
            let ctx = canvas.getContext('2d');
            if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        if (isDesktopActive && bV && !sysConfig.optBg) {
            bV.style.display = 'block';
            bV.play().catch(e=>{});
        }
    }
}

window.Hubertcustomstyleee = function(k, v) {
    sysConfig[k] = v;
    try {
        localStorage.setItem('figure_sys_config', JSON.stringify(sysConfig));
    } catch(e) {}
    if(k === 'barDesign') {
        applyDockStyles();
    }
    if(k === 'lockLayout') {
        let modeMap = {
            sddm: 'sddm', centered: 'sddm',
            stacked: 'stacked',
            bento: 'bento', 'left-column': 'bento',
            minimal: 'minimal', minimalist: 'minimal',
            classic: 'classic', clean: 'classic'
        };
        let mapped = modeMap[v] || 'sddm';
        try {
            let rawFos = localStorage.getItem('figure_os_step1_v8');
            let fosObj = rawFos ? JSON.parse(rawFos) : {};
            fosObj.lockMode = mapped;
            localStorage.setItem('figure_os_step1_v8', JSON.stringify(fosObj));
        } catch(e) {}
        if (window.FOSLock && window.FOSLock.applyLockMode) {
            window.FOSLock.applyLockMode(mapped);
        } else {
            let lockScr = document.getElementById('lock-screen');
            if (lockScr) lockScr.setAttribute('data-mode', mapped);
        }
    }
    Hubertbroadcastsettingsupdatee();
};

window.Hubertdockpositionnn = function(val) {
    sysConfig.barOrient = val;
    try {
        localStorage.setItem('figure_sys_config', JSON.stringify(sysConfig));
    } catch(e) {}
    let dw = document.getElementById('dock-wrapper');
    let dc = document.getElementById('dock-container');
    if (dw && !sysConfig.windowsTaskbarMode) {
        dw.className = 'dock-wrap-' + val;
    }
    if (dc && !sysConfig.windowsTaskbarMode) {
        dc.className = 'dock-' + val;
    }
    let trig = document.getElementById('dock-trigger');
    if (trig) {
        trig.className = '';
        trig.classList.add('dock-trigger-' + val);
    }
    Hubertbroadcastsettingsupdatee();
};

var cloaks = {
    none: {title: "Figure OS", icon: "Videos/Figure.PNG"},
    google: {title: "Google", icon: "https://www.google.com/favicon.ico"},
    drive: {title: "My Drive - Google Drive", icon: "https://ssl.gstatic.com/images/branding/product/1x/drive_2020q4_32dp.png"},
    canvas: {title: "Dashboard", icon: "https://du11hjcvx0uqb.cloudfront.net/br/dist/images/favicon-e10d657a73.ico"},
    classroom: {title: "Classes", icon: "https://ssl.gstatic.com/classroom/favicon.png"}
};

window.updateCloak = function(k) {
    sysConfig.cloak = k;
    try {
        localStorage.setItem('figure_sys_config', JSON.stringify(sysConfig));
    } catch(e) {}
    applyCloak();
    Hubertbroadcastsettingsupdatee();
};

function applyCloak() {
    let k = sysConfig.cloak || 'none';
    let sel = cloaks[k];
    let ics = document.querySelectorAll("link[rel*='icon']");
    for(let i=0; i<ics.length; i++) ics[i].remove();
    
    if(sel && k !== 'none') {
        document.title = sel.title;
        let n = document.createElement('link');
        n.type = 'image/x-icon'; n.rel = 'shortcut icon'; n.href = sel.icon;
        document.getElementsByTagName('head')[0].appendChild(n);
    } else {
        document.title = "Figure OS";
        let n = document.createElement('link');
        n.type = 'image/png'; n.rel = 'shortcut icon'; n.href = 'Videos/Figure.PNG';
        document.getElementsByTagName('head')[0].appendChild(n);
    }
}
setInterval(applyCloak, 2000);

if(isMobile) {
    let mW = document.getElementById('mobile-warning');
    if(mW && mW.showModal) mW.showModal();
    else if(mW) mW.style.display = 'flex';
    
    let lTap = 0;
    document.addEventListener('touchstart', function(e) {
        let t = new Date().getTime();
        let tl = t - lTap;
        if(tl < 500 && tl > 0) {
            if(mW && mW.close) mW.close();
            else if(mW) mW.style.display = 'none';
        }
        lTap = t;
    });
}

window.onbeforeunload = function(e) {
    if(sysConfig.redirectConfirm) {
        let msg = "Leave Figure OS shell?";
        e.returnValue = msg; return msg;
    }
};

function Hubertgetfullsystemstateee() {
    let fosObj = {};
    try {
        fosObj = JSON.parse(localStorage.getItem('figure_os_step1_v8')) || {};
    } catch(e) {}
    return {
        sysConfig: sysConfig,
        unlockedWallpapers: unlockedWallpapers,
        wallpaperRegistry: wallpaperRegistry,
        apps: APPS,
        thirdPartyApps: THIRD_PARTY_APPS,
        dockOrder: dockOrder,
        mutedApps: mutedApps,
        desktopLayout: desktopLayout,
        userName: localStorage.getItem('figure_user_name') || fosObj.username || 'User',
        pcName: localStorage.getItem('figure_pc_name') || sysConfig.pcName || 'Figure PC',
        pfpDataUrl: fosObj.pfpDataUrl || '',
        customWidgets: customWidgets
    };
}

function Hubertbroadcastsettingsupdatee() {
    let iframes = document.querySelectorAll('iframe');
    let state = Hubertgetfullsystemstateee();
    iframes.forEach(f => {
        try {
            f.contentWindow.postMessage({ type: 'SYS_STATE_SYNC', data: state }, '*');
        } catch(e) {}
    });
}

window.Hubertexportfullsavenn = function() {
    let dump = {
        version: "3.2.0",
        date: new Date().toISOString(),
        sysConfig: sysConfig,
        thirdPartyApps: THIRD_PARTY_APPS,
        dockOrder: dockOrder,
        desktopLayout: desktopLayout,
        mutedApps: mutedApps,
        customWallpapers: customWallpapers,
        customWidgets: customWidgets,
        userName: localStorage.getItem('figure_user_name') || 'User',
        pcName: localStorage.getItem('figure_pc_name') || 'Figure PC',
        dockColor: localStorage.getItem('figure_dock_color_pref') || '#08090b',
        dockAlpha: localStorage.getItem('figure_dock_alpha_pref') || '0.6',
        dockBgUrl: localStorage.getItem('figure_dock_bg_pref') || '',
        fosSetupState: (function() { try { return JSON.parse(localStorage.getItem('figure_os_step1_v8') || 'null'); } catch(e) { return null; } })()
    };

    let jsonText = JSON.stringify(dump, null, 2);

    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(jsonText).catch(function() {});
        }
    } catch(e) {}

    try {
        let base64Encoded = btoa(unescape(encodeURIComponent(jsonText)));
        let dataUri = 'data:application/json;charset=utf-8;base64,' + base64Encoded;
        let dlAnchor = document.createElement('a');
        dlAnchor.style.display = 'none';
        dlAnchor.href = dataUri;
        dlAnchor.download = "figure_os_backup.json";
        document.body.appendChild(dlAnchor);
        dlAnchor.click();
        setTimeout(function() {
            dlAnchor.remove();
        }, 1000);
        Hubertshownotiieee("System Backup", "Backup file created and copied to clipboard.", "settings");
    } catch(err) {
        prompt("Copy your system backup data below:", jsonText);
    }
};

window.Hubertimportfullsavenn = function(jsonText) {
    try {
        let dump = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
        if (!dump || typeof dump !== 'object') throw new Error("Invalid backup format");
        
        if (dump.sysConfig) localStorage.setItem('figure_sys_config', JSON.stringify(dump.sysConfig));
        if (dump.thirdPartyApps) localStorage.setItem('figure_3rd_party_apps', JSON.stringify(dump.thirdPartyApps));
        if (dump.dockOrder) localStorage.setItem('figure_dock_order', JSON.stringify(dump.dockOrder));
        if (dump.desktopLayout) localStorage.setItem('figure_desktop_layout', JSON.stringify(dump.desktopLayout));
        if (dump.mutedApps) localStorage.setItem('figure_muted_apps', JSON.stringify(dump.mutedApps));
        if (dump.customWallpapers) localStorage.setItem('figure_custom_wallpapers', JSON.stringify(dump.customWallpapers));
        if (dump.customWidgets) localStorage.setItem('figure_custom_widgets', JSON.stringify(dump.customWidgets));
        if (dump.userName) localStorage.setItem('figure_user_name', dump.userName);
        if (dump.pcName) localStorage.setItem('figure_pc_name', dump.pcName);
        if (dump.dockColor) localStorage.setItem('figure_dock_color_pref', dump.dockColor);
        if (dump.dockAlpha) localStorage.setItem('figure_dock_alpha_pref', dump.dockAlpha);
        if (dump.dockBgUrl) localStorage.setItem('figure_dock_bg_pref', dump.dockBgUrl);
        if (dump.fosSetupState) localStorage.setItem('figure_os_step1_v8', JSON.stringify(dump.fosSetupState));

        Hubertshownotiieee("Backup Restored", "Reloading Figure OS environment...", "settings");
        setTimeout(() => location.reload(), 1000);
    } catch(err) {
        Hubertshownotiieee("Import Error", "Could not parse the backup file.", "settings");
    }
};

window.Hubertreopenlastclosedappnn = function() {
    hideAllCtx();
    if (lastClosedAppId && (APPS[lastClosedAppId] || HIDDEN_INTERNAL_APPS[lastClosedAppId])) {
        openWindow(lastClosedAppId);
    }
};

window.addEventListener('message', function(event) {
    let d = event.data;
    if (!d) return;
    
    if (d.type === 'GET_SYS_STATE') {
        if (event.source) {
            event.source.postMessage({ type: 'SYS_STATE_RESPONSE', data: Hubertgetfullsystemstateee() }, '*');
        }
    } else if (d.type === 'GET_INSTALLED_APPS') {
        if (event.source) {
            event.source.postMessage({ type: 'INSTALLED_APPS_RESPONSE', apps: Object.keys(APPS) }, '*');
        }
    } else if (d.type === 'UPDATE_SYS_CONFIG') {
        if (d.key && d.value !== undefined) {
            window.updateSysSetting(d.key, d.value);
        }
    } else if (d.type === 'NOTI') {
        Hubertshownotiieee(d.title, d.body, d.appId || 'system');
    } else if (d.type === 'DISPLAYOVER') {
        let ov = document.getElementById('display-over-container');
        if (ov) {
            ov.innerHTML = d.html || '';
            ov.style.pointerEvents = d.html ? 'auto' : 'none';
        }
    } else if (d.type === 'INSTALL_APP') {
        Hubertinstallappnn(d.appData, d.callback);
    } else if (d.type === 'DELETE_APP') {
        Hubertdeleteappnn(d.appId);
    } else if (d.type === 'TOGGLE_APP_MUTE') {
        Huberttoggleappmutenn(d.appId);
    } else if (d.type === 'UNPIN_ALL_APPS') {
        Hubertunpinallappsnn();
    } else if (d.type === 'RENAME_USER_PROFILE') {
        try {
            let rawFos = localStorage.getItem('figure_os_step1_v8');
            let fosObj = rawFos ? JSON.parse(rawFos) : {};
            if (d.name) {
                localStorage.setItem('figure_user_name', d.name.trim());
                fosObj.username = d.name.trim();
            }
            if ('pfpDataUrl' in d) {
                fosObj.pfpDataUrl = d.pfpDataUrl || '';
            }
            localStorage.setItem('figure_os_step1_v8', JSON.stringify(fosObj));
        } catch(e) {}
        if (window.FOSLock && window.FOSLock.syncFromStorage) window.FOSLock.syncFromStorage();
        Hubertbroadcastsettingsupdatee();
    } else if (d.type === 'EXPORT_FULL_SAVE') {
        Hubertexportfullsavenn();
    } else if (d.type === 'IMPORT_FULL_SAVE') {
        Hubertimportfullsavenn(d.data);
    } else if (d.type === 'SPOTIFY_SYNC') {
        if (d.track) updateSpotifyPlaybackUI(d.track);
    } else if (d.type === 'CHANGE_CSS' || d.type === 'INJECT_STYLE') {
        let styleTag = document.getElementById('custom-app-style');
        if (!styleTag) {
            styleTag = document.createElement('style');
            styleTag.id = 'custom-app-style';
            document.head.appendChild(styleTag);
        }
        styleTag.textContent = d.css || d.style || '';
    } else if (d.type === 'SET_SYSTEM_THEME') {
        let themeTag = document.getElementById('system-theme-override');
        if (!themeTag) {
            themeTag = document.createElement('style');
            themeTag.id = 'system-theme-override';
            document.head.appendChild(themeTag);
        }
        themeTag.textContent = d.css || '';
    } else if (d.type === 'OPEN_WALLPAPER_TARGET_MODAL') {
        let key = d.wallpaperKey;
        if (!key && d.wallpaperUrl) {
            key = 'custom_' + Date.now();
            let newObj = { id: key, name: d.wallpaperName || 'Custom Wallpaper', url: d.wallpaperUrl, locked: false };
            wallpaperRegistry[key] = newObj;
            saveCustomWallpaper(key, newObj);
        }
        if (key && wallpaperRegistry[key]) {
            Hubertopenwptargetmodalnn(key);
        }
    } else if (d.type === 'CHANGE_WALLPAPER') {
        let mode = d.target || d.mode || 'home';
        let key = d.wallpaperKey;
        let obj = d.wallpaperObj;

        if (obj && obj.id && obj.url) {
            key = obj.id;
            wallpaperRegistry[key] = obj;
            saveCustomWallpaper(key, obj);
        } else if (d.wallpaperUrl) {
            key = key || ('custom_' + Date.now());
            let newObj = { id: key, name: d.wallpaperName || 'Custom Wallpaper', url: d.wallpaperUrl, locked: false };
            wallpaperRegistry[key] = newObj;
            saveCustomWallpaper(key, newObj);
        }

        let targetWall = wallpaperRegistry[key];
        if (targetWall) {
            let absUrl = getAbsoluteMediaUrl(targetWall.url);
            let bV = document.getElementById('bg-video');
            let bI = document.getElementById('bg-img');
            let lV = document.getElementById('lock-video');
            let lI = document.getElementById('lock-img');

            if (mode === 'home' || mode === 'both' || mode === 'desktop') {
                applyMediaToElements(absUrl, bV, bI, true);
                updateSysSetting('homeWallpaper', key);
            }
            if (mode === 'lock' || mode === 'both') {
                applyMediaToElements(absUrl, lV, lI, false);
                updateSysSetting('lockWallpaper', key);
                if (window.FOSLock && window.FOSLock.applyBackdropSelection) {
                    window.FOSLock.applyBackdropSelection('wallpaper');
                }
            }
            updateWallpaperLoop();
        }
    } else if (d.type === 'ADD_WIDGET') {
        let target = d.target || 'desktop';
        let widgetData = d.widgetData;
        if (widgetData) {
            if (target === 'desktop') {
                if (customWidgets.desktop.length >= 3) {
                    Hubertshownotiieee("Widget Limit", "Maximum of 3 widgets allowed on the desktop.", "settings");
                    return;
                }
                widgetData.id = 'widget_' + Date.now();
                widgetData.x = widgetData.x || (Math.floor(Math.random() * 150) + 60);
                widgetData.y = widgetData.y || (Math.floor(Math.random() * 150) + 60);
                customWidgets.desktop.push(widgetData);
            } else if (target === 'lock') {
                widgetData.id = 'lock_widget_' + Date.now();
                customWidgets.lock.push(widgetData);
            } else if (target === 'dock') {
                widgetData.id = 'dock_widget_' + Date.now();
                customWidgets.dock = widgetData;
            }
            saveWidgets();
            Hubertbroadcastsettingsupdatee();
        }
    } else if (d.type === 'REMOVE_WIDGET') {
        if (d.widgetId) {
            customWidgets.desktop = customWidgets.desktop.filter(w => w.id !== d.widgetId);
            customWidgets.lock = customWidgets.lock.filter(w => w.id !== d.widgetId);
            if (customWidgets.dock && customWidgets.dock.id === d.widgetId) customWidgets.dock = null;
            saveWidgets();
            Hubertbroadcastsettingsupdatee();
        }
    }
});

function Hubertrenderwidgetsnn() {
    let deskLayer = document.getElementById('desktop-widgets-layer');
    if (deskLayer) {
        deskLayer.innerHTML = '';
        customWidgets.desktop.forEach((wData) => {
            let el = document.createElement('div');
            el.className = 'os-widget';
            el.id = wData.id;
            el.style.left = (wData.x || 80) + 'px';
            el.style.top = (wData.y || 80) + 'px';
            el.innerHTML = wData.html || '';
            el.onclick = function(e) { e.stopPropagation(); };
            el.oncontextmenu = function(e) {
                e.preventDefault();
                e.stopPropagation();
                openWidgetCtx(e, wData.id, 'desktop');
            };
            deskLayer.appendChild(el);
            setTimeout(() => executeWidgetScripts(el), 10);
        });
    }

    let lockContainer = document.getElementById('lock-widgets-container');
    if (lockContainer) {
        lockContainer.innerHTML = '';
        customWidgets.lock.forEach((wData) => {
            let el = document.createElement('div');
            el.className = 'os-widget';
            el.id = wData.id;
            if (wData.x !== undefined && wData.y !== undefined) {
                el.style.position = 'fixed';
                el.style.left = wData.x + 'px';
                el.style.top = wData.y + 'px';
            } else {
                el.style.position = 'relative';
            }
            el.innerHTML = wData.html || '';
            el.onclick = function(e) { e.stopPropagation(); };
            el.oncontextmenu = function(e) {
                e.preventDefault();
                e.stopPropagation();
                openWidgetCtx(e, wData.id, 'lock');
            };
            lockContainer.appendChild(el);
            setTimeout(() => executeWidgetScripts(el), 10);
        });
    }

    let dockIsland = document.getElementById('dock-widget-island');
    if (dockIsland) {
        if (customWidgets.dock && customWidgets.dock.html) {
            dockIsland.style.display = 'flex';
            dockIsland.innerHTML = customWidgets.dock.html;
            dockIsland.onclick = function(e) { e.stopPropagation(); };
            dockIsland.oncontextmenu = function(e) {
                e.preventDefault();
                e.stopPropagation();
                openWidgetCtx(e, customWidgets.dock.id, 'dock');
            };
            setTimeout(() => executeWidgetScripts(dockIsland), 10);
        } else {
            dockIsland.style.display = 'none';
            dockIsland.innerHTML = '';
        }
    }
}

function executeWidgetScripts(container) {
    if (!container) return;
    let scripts = Array.from(container.querySelectorAll('script'));
    scripts.forEach(s => {
        let code = s.textContent;
        s.remove();
        if (code && code.trim()) {
            try {
                let scopedRunner = new Function('widgetScope', `
                    try {
                        ${code}
                    } catch(err) {}
                `);
                scopedRunner(container);
            } catch(e) {}
        } else if (s.src) {
            let n = document.createElement('script');
            n.src = s.src;
            document.head.appendChild(n);
        }
    });
}

function openWidgetCtx(e, widgetId, type) {
    hideAllCtx();
    activeWidgetCtxId = widgetId;
    let m = document.getElementById('widget-context-menu');
    let moveBtn = document.getElementById('ctx-move-widget');
    if (m) {
        if (moveBtn) {
            moveBtn.style.display = (type === 'dock') ? 'none' : 'flex';
        }
        m.style.display = 'block';
        let posX = e.pageX;
        let posY = e.pageY;
        if (posY + 120 > window.innerHeight) posY = window.innerHeight - 130;
        if (posX + 200 > window.innerWidth) posX = window.innerWidth - 200;
        m.style.left = posX + 'px';
        m.style.top = posY + 'px';
    }
}

document.getElementById('ctx-delete-widget').onclick = function() {
    if (activeWidgetCtxId) {
        customWidgets.desktop = customWidgets.desktop.filter(w => w.id !== activeWidgetCtxId);
        customWidgets.lock = customWidgets.lock.filter(w => w.id !== activeWidgetCtxId);
        if (customWidgets.dock && customWidgets.dock.id === activeWidgetCtxId) customWidgets.dock = null;
        saveWidgets();
        Hubertbroadcastsettingsupdatee();
    }
    hideAllCtx();
};

document.getElementById('ctx-move-widget').onclick = function() {
    if (activeWidgetCtxId) {
        let el = document.getElementById(activeWidgetCtxId);
        if (el) {
            isMovingWidget = true;
            el.classList.add('moving-widget');
            
            let offX = 50;
            let offY = 25;
            
            let isLockWidget = false;
            let foundLock = customWidgets.lock.find(w => w.id === activeWidgetCtxId);
            let foundDesk = customWidgets.desktop.find(w => w.id === activeWidgetCtxId);
            
            if (foundLock) {
                isLockWidget = true;
                el.style.position = 'fixed';
            }
            
            let onMove = function(e) {
                el.style.left = Math.max(10, e.clientX - offX) + 'px';
                el.style.top = Math.max(10, e.clientY - offY) + 'px';
            };
            
            let onUp = function(e) {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                el.classList.remove('moving-widget');
                
                if (isLockWidget && foundLock) {
                    foundLock.x = parseInt(el.style.left);
                    foundLock.y = parseInt(el.style.top);
                } else if (foundDesk) {
                    foundDesk.x = parseInt(el.style.left);
                    foundDesk.y = parseInt(el.style.top);
                }
                
                try {
                    localStorage.setItem('figure_custom_widgets', JSON.stringify(customWidgets));
                } catch(e) {}
                Hubertbroadcastsettingsupdatee();
                
                setTimeout(() => {
                    isMovingWidget = false;
                }, 100);
            };
            
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        }
    }
    hideAllCtx();
};

var notificationHistory = [];
try {
    notificationHistory = JSON.parse(localStorage.getItem('figure_notification_history')) || [];
} catch(e) {}

function Hubertshownotiieee(title, body, appId) {
    if (mutedApps[appId]) return;
    let app = APPS[appId] || HIDDEN_INTERNAL_APPS[appId] || { title: 'System', icon: 'Videos/Figure.PNG' };

    notificationHistory.push({ title: title, body: body, appTitle: app.title, appIcon: app.icon, id: Date.now() + Math.random() });
    try {
        localStorage.setItem('figure_notification_history', JSON.stringify(notificationHistory));
    } catch(e) {}
    Hubertloadnotificationhistorynn();
    if (window.FOSLock && window.FOSLock.syncNotifications) window.FOSLock.syncNotifications();

    if (window.FOSLock && window.FOSLock.isDnd && window.FOSLock.isDnd()) return;

    let container = document.getElementById('figure-notification-container');
    if (!container) return;
    
    let card = document.createElement('div');
    card.className = 'figure-noti';
    
    card.innerHTML = `
        <div class="figure-noti-header">
            <div class="figure-noti-app-info">
                <img src="${app.icon}" class="figure-noti-icon">
                <span class="figure-noti-app-name">${app.title}</span>
            </div>
            <div class="figure-noti-actions">
                <button class="figure-noti-mute" onclick="window.Huberttoggleappmutenn('${appId}')">
                    <i class="fas fa-bell-slash"></i>
                    <span class="figure-noti-mute-tooltip">Mute ${app.title}</span>
                </button>
                <span style="cursor:pointer;" onclick="window.Hubertclosenotificationnn(this)">✕</span>
            </div>
        </div>
        <div class="figure-noti-body">
            <strong>${title}</strong><br>
            <span>${body}</span>
        </div>
    `;
    
    container.appendChild(card);
    setTimeout(() => card.classList.add('show'), 50);

    setTimeout(() => {
        card.classList.remove('show');
        setTimeout(() => card.remove(), 300);
    }, 6000);
}

function Hubertloadnotificationhistorynn() {
    let histList = document.getElementById('noti-history-list');
    let histEmpty = document.getElementById('noti-history-empty');
    if (!histList) return;
    histList.innerHTML = '';
    if (notificationHistory.length > 0) {
        if (histEmpty) histEmpty.style.display = 'none';
        for (let i = notificationHistory.length - 1; i >= 0; i--) {
            let item = document.createElement('div');
            item.className = 'cc-tile';
            item.style.marginBottom = '10px';
            let iconSrc = notificationHistory[i].appIcon || 'Videos/Figure.PNG';
            item.innerHTML = `<div class="cc-tile-header" style="display:flex; align-items:center; gap:8px;"><img src="${iconSrc}" class="noti-history-item-icon"><span>${notificationHistory[i].appTitle}</span></div><div style="font-size:12px;color:#aaa;"><strong>${notificationHistory[i].title}</strong>: ${notificationHistory[i].body}</div>`;
            histList.appendChild(item);
        }
    } else {
        if (histEmpty) histEmpty.style.display = 'block';
    }
}

window.Hubertclearnotificationhistorynn = function() {
    notificationHistory = [];
    try {
        localStorage.setItem('figure_notification_history', JSON.stringify(notificationHistory));
    } catch(e) {}
    Hubertloadnotificationhistorynn();
    if (window.FOSLock && window.FOSLock.syncNotifications) window.FOSLock.syncNotifications();
};

window.Hubertclosenotificationnn = function(btn) {
    let card = btn.closest('.figure-noti');
    if (card) {
        card.classList.remove('show');
        setTimeout(() => card.remove(), 300);
    }
};

function checkSpecsAndPreloadAssets() {
    let defaultImages = [
        'Videos/Figure.PNG',
        'script/Apps/Cine/Netflix.png',
        'https://cdn.pixabay.com/photo/2016/10/22/00/15/spotify-1759471_1280.jpg',
        'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSDLgNtpHiemRWYu4XGNOIJD8VZ8Q-HQBoxefna7Zm6jA&s=10',
        'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSeD89ZcX5W1FBtal7RerasT27q-OmZqnBixQ&s',
        'https://support.apple.com/content/dam/edam/applecare/images/en_US/psp_heros/mini-hero-messages.png',
        'https://cdn.iconscout.com/icon/free/png-256/free-apple-settings-icon-svg-download-png-493162.png',
        'https://upload.wikimedia.org/wikipedia/commons/6/67/App_Store_%28iOS%29.svg',
        'https://upload.wikimedia.org/wikipedia/commons/5/53/Airdrop_logo_2025.png'
    ];
    
    defaultImages.forEach(src => {
        let img = new Image();
        img.src = src;
        resolvedIconCache[src] = src;
    });
}

document.addEventListener("DOMContentLoaded", function() {
    checkSpecsAndPreloadAssets();

    try {
        window.history.pushState({ figureOS: true }, "", window.location.href);
        window.addEventListener('popstate', function(e) {
            window.history.pushState({ figureOS: true }, "", window.location.href);
        });
    } catch(err) {}

    ensureAppleSvgMask();
    applySystemSettings();
    renderUI();
    renderLockQuickApps();
    Hubertrenderwidgetsnn();
    initWallpapers();
    setupAppContextMenu();
    initBatteryStatus();
    Hubertloadnotificationhistorynn();
    setupDrawerSwipeGestures();
    initInteractiveBackground();
    setupFpsMouseGuard();
    setupDockReactiveMouseListener();

    if (window.FOSLock && window.FOSLock.init) {
        window.FOSLock.init();
    }
    
    let wChk = document.getElementById('wp-loop-chk');
    if (wChk) wChk.checked = sysConfig.wpLoop;
    
    let dcEl = document.getElementById('dock-container');
    if (dcEl) {
        dcEl.addEventListener('wheel', function(e) {
            if (sysConfig.barOrient === 'left' || sysConfig.barOrient === 'right') {
                dcEl.scrollTop += e.deltaY;
            } else {
                dcEl.scrollLeft += (e.deltaY || e.deltaX);
            }
        }, { passive: true });
    }
    
    let urlP = new URLSearchParams(window.location.search);
    let stApp = urlP.get('app');
    
    let appDrawer = document.getElementById('app-drawer');
    if (appDrawer) {
        appDrawer.addEventListener('click', function(e) {
            if (e.target === appDrawer && !isDrawerDragging) {
                toggleAppDrawer();
            }
        });
    }

    let cloudScene = document.getElementById('figure-cloud-scene');
    if (cloudScene) {
        cloudScene.addEventListener('wheel', function(e) {
            if (e.deltaY < 0) {
                Hubertdismisscloudscenenn();
            }
        });
    }
    
    if(stApp && (APPS[stApp] || HIDDEN_INTERNAL_APPS[stApp])) {
        bootActive = false;
        document.getElementById('boot-layer').style.display = 'none';
        document.getElementById('lock-screen').classList.remove('active');
        isDesktopActive = true;
        let fpsWrapper = document.getElementById('fps-counter-wrapper');
        if (fpsWrapper) fpsWrapper.style.display = 'block';
        if(!sysConfig.optBg && !sysConfig.performanceMode) {
            let bV = document.getElementById('bg-video');
            if(bV && bV.style.display !== 'none') bV.play().catch(e=>{});
        }
        loadDesktop();
        updateSidebarData();
        setTimeout(()=>toggleApp(stApp), 500);
    } else {
        document.getElementById('boot-layer').style.display = 'block';
        loadDesktop();
        updateSidebarData();
    }
});

function setupDockReactiveMouseListener() {
    let dc = document.getElementById('dock-container');
    if (!dc) return;
    dc.addEventListener('mousemove', function(e) {
        let rect = dc.getBoundingClientRect();
        let x = e.clientX - rect.left;
        let y = e.clientY - rect.top;
        dc.style.setProperty('--dock-mouse-x', x + 'px');
        dc.style.setProperty('--dock-mouse-y', y + 'px');
    });
}

function setupFpsMouseGuard() {
    let fpsWrapper = document.getElementById('fps-counter-wrapper');
    if (!fpsWrapper) return;
    window.addEventListener('mousemove', function(e) {
        if (!isDesktopActive) return;
        let x = e.clientX;
        let y = e.clientY;
        let h = window.innerHeight;
        let isLeft = sysConfig.barOrient === 'left';
        let thresholdX = isLeft ? 150 : 90;
        let thresholdY = h - 60;
        if (x < thresholdX && y > thresholdY) {
            fpsWrapper.classList.add('fps-hidden');
        } else {
            fpsWrapper.classList.remove('fps-hidden');
        }
    });
}

var isDrawerDragging = false;

function setupDrawerSwipeGestures() {
    let wrap = document.getElementById('drawer-pages-wrapper');
    let drawer = document.getElementById('app-drawer');
    if (!wrap || !drawer) return;
    
    let startX = 0;
    let deltaX = 0;
    let lastWheelTime = 0;
    
    window.addEventListener('keydown', function(e) {
        let d = document.getElementById('app-drawer');
        if (!d || !d.classList.contains('open')) return;
        if (e.target && e.target.tagName === 'INPUT') return;
        
        let allKeys = Object.keys(APPS).filter(k => k !== 'figure-cloud' && k !== 'figurex');
        let maxPage = Math.ceil(allKeys.length / 20) || 1;
        
        if (e.key === 'ArrowRight' && currentDrawerPage < maxPage - 1) {
            Hubertsetdrawerpagenn(currentDrawerPage + 1);
        } else if (e.key === 'ArrowLeft' && currentDrawerPage > 0) {
            Hubertsetdrawerpagenn(currentDrawerPage - 1);
        }
    });

    wrap.addEventListener('wheel', function(e) {
        let now = Date.now();
        if (now - lastWheelTime < 350) return;
        
        let allKeys = Object.keys(APPS).filter(k => k !== 'figure-cloud' && k !== 'figurex');
        let maxPage = Math.ceil(allKeys.length / 20) || 1;
        
        if (Math.abs(e.deltaX) > 20) {
            e.preventDefault();
            lastWheelTime = now;
            if (e.deltaX > 0 && currentDrawerPage < maxPage - 1) {
                Hubertsetdrawerpagenn(currentDrawerPage + 1);
            } else if (e.deltaX < 0 && currentDrawerPage > 0) {
                Hubertsetdrawerpagenn(currentDrawerPage - 1);
            }
        }
    });

    wrap.addEventListener('mousedown', function(e) {
        if (e.target.closest('.drawer-item') || e.target.closest('.drawer-search-input') || e.target.closest('.drawer-pin-btn')) return;
        isDrawerDragging = false;
        startX = e.clientX;
        deltaX = 0;
        
        let onMouseMove = function(ev) {
            deltaX = ev.clientX - startX;
            if (Math.abs(deltaX) > 10) {
                isDrawerDragging = true;
                wrap.classList.add('dragging-pages');
            }
        };
        
        let onMouseUp = function() {
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
            wrap.classList.remove('dragging-pages');
            
            let allKeys = Object.keys(APPS).filter(k => k !== 'figure-cloud' && k !== 'figurex');
            let maxPage = Math.ceil(allKeys.length / 20) || 1;
            
            if (deltaX < -45 && currentDrawerPage < maxPage - 1) {
                Hubertsetdrawerpagenn(currentDrawerPage + 1);
            } else if (deltaX > 45 && currentDrawerPage > 0) {
                Hubertsetdrawerpagenn(currentDrawerPage - 1);
            }
            
            setTimeout(() => { isDrawerDragging = false; }, 80);
        };
        
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
    });
}

window.Hubertpinnedclickfromdrawer = function(appId) {
    if (!APPS[appId] || appId === 'figure-cloud' || appId === 'figurex') return;
    
    let isAlreadyPinned = APPS[appId].pinned;
    if (isAlreadyPinned) {
        APPS[appId].pinned = false;
        dockOrder = dockOrder.filter(k => k !== appId);
        syncPins();
        renderUI();
        return;
    }
    
    let currentPinnedCount = dockOrder.filter(k => (APPS[k] && APPS[k].pinned) || k.startsWith('folder_')).length;
    if (currentPinnedCount >= 10) {
        Hubertshownotiieee("Dock Limit Reached", "You have 10 apps pinned. Please unpin an app, and then you can pin the app you want.", "settings");
        return;
    }
    
    APPS[appId].pinned = true;
    if (!dockOrder.includes(appId)) dockOrder.push(appId);
    syncPins();
    renderUI();
};

var currentTourStep = 0;
function checkTourStatus() {
    let done = localStorage.getItem('figure_tour_done');
    let tipBox = document.getElementById('drawer-tip-box');
    if (!done && tipBox) {
        currentTourStep = 1;
        let textEl = document.getElementById('drawer-tip-text');
        if (textEl) textEl.innerText = "Drag app to place on your homescreen";
        tipBox.style.display = 'block';
    }
}

window.Hubertadvancetourstepnn = function() {
    let textEl = document.getElementById('drawer-tip-text');
    let nextBtn = document.getElementById('drawer-tip-next-btn');
    if (currentTourStep === 1) {
        currentTourStep = 2;
        if (textEl) textEl.innerText = "Right-click on app for options!";
        if (nextBtn) nextBtn.innerText = "Done";
    } else {
        Hubertclosetourguideenn();
    }
};

window.Hubertclosetourguideenn = function() {
    let tipBox = document.getElementById('drawer-tip-box');
    if (tipBox) tipBox.style.display = 'none';
    try {
        localStorage.setItem('figure_tour_done', 'true');
    } catch(e) {}
};

function initBatteryStatus() {
    let levelEl = document.getElementById('hud-battery-level');
    let fillEl = document.getElementById('hud-battery-meter-fill');
    let boltEl = document.getElementById('hud-battery-bolt');
    
    if ('getBattery' in navigator) {
        navigator.getBattery().then(function(battery) {
            function updateBatteryUI() {
                let level = Math.round(battery.level * 100);
                if (levelEl) levelEl.innerText = level + '%';
                if (fillEl) fillEl.style.width = level + '%';
                if (boltEl) boltEl.style.display = battery.charging ? 'inline-block' : 'none';
                
                if (fillEl) {
                    if (battery.charging) {
                        fillEl.style.background = 'var(--accent-color, #ffffff)';
                    } else if (level <= 15) {
                        fillEl.style.background = '#ef4444';
                    } else if (level <= 35) {
                        fillEl.style.background = '#f5a623';
                    } else {
                        fillEl.style.background = 'var(--accent-color, #ffffff)';
                    }
                }
            }
            updateBatteryUI();
            battery.addEventListener('levelchange', updateBatteryUI);
            battery.addEventListener('chargingchange', updateBatteryUI);
        }).catch(function() {
            if (levelEl) levelEl.innerText = '100%';
            if (fillEl) fillEl.style.width = '100%';
        });
    } else {
        if (levelEl) levelEl.innerText = '100%';
        if (fillEl) fillEl.style.width = '100%';
    }
}

function renderLockQuickApps() {
    let container = document.getElementById('lock-quick-apps-container');
    if (!container) return;
    container.innerHTML = '';
    
    let featuredKeys = ['web', 'term', 'dihcord', 'appstore'];
    featuredKeys.forEach(key => {
        let app = APPS[key];
        if (app) {
            let item = document.createElement('div');
            item.className = 'lock-quick-item';
            item.title = 'Open ' + app.title;
            item.innerHTML = `<img src="${app.icon}" class="lock-quick-img">`;
            item.onclick = function(e) {
                e.stopPropagation();
                window.Hubertopenlockquickappnn(key);
            };
            container.appendChild(item);
        }
    });
}

function renderUI() {
    let dk = document.getElementById('dock-container');
    let isTaskbar = sysConfig.windowsTaskbarMode || false;

    let dh = '<div class="dock-item dock-control-btn" onclick="event.stopPropagation(); toggleApp(\'ciniai\');"><img src="Videos/Figure.PNG" style="width: 22px; height: 22px; object-fit: contain;"></div><div class="dock-sep"></div><div class="dock-item dock-control-btn" onclick="toggleAppDrawer()"><svg class="app-library-svg" viewBox="0 0 24 24" width="20" height="20"><rect x="3" y="3" width="8" height="8" rx="2.5" fill="currentColor"/><rect x="13" y="3" width="8" height="8" rx="2.5" fill="currentColor"/><rect x="3" y="13" width="8" height="8" rx="2.5" fill="currentColor"/><rect x="13" y="13" width="8" height="8" rx="2.5" fill="currentColor"/></svg></div><div class="dock-sep"></div>';
    
    dockOrder = dockOrder.filter(id => id !== 'figure-cloud' && id !== 'figurex' && (APPS[id] || id.startsWith('folder_')));
    for (let id in APPS) {
        if (id !== 'figure-cloud' && id !== 'figurex' && APPS[id].pinned && !dockOrder.includes(id)) {
            dockOrder.push(id);
        }
    }
    
    dockOrder.forEach(id => {
        if (id.startsWith('folder_')) {
            let folderData = desktopLayout.find(item => item.type === 'folder' && item.folderId === id);
            if (!folderData) {
                folderData = { customName: 'Folder', apps: ['web', 'term'] };
            }
            let gH = `<div class="d-folder-grid" style="width:26px;height:26px;padding:2px;gap:1px;">`;
            folderData.apps.slice(0, 4).forEach(function(a) { if(APPS[a]) gH += '<img src="' + APPS[a].icon + '">'; });
            gH += '</div>';
            let labelText = isTaskbar ? '<span class="taskbar-app-label">' + (folderData.customName || 'Folder') + '</span>' : '';
            dh += '<div class="dock-item" data-id="'+id+'" onmousedown="DragSystem.start(event,this,\'dock\',\''+id+'\')" onclick="if(!DragSystem.isDragMove) Hubertopenfolderpopnn({customName:\''+(folderData.customName || 'Folder')+'\', apps:'+JSON.stringify(folderData.apps)+'}, -1)"><div class="app-icon-wrap">' + gH + '</div>' + labelText + '</div>';
        } else if (APPS[id] && APPS[id].pinned && id !== 'figure-cloud' && id !== 'figurex') {
            let winActive = document.getElementById('win-' + id);
            let activeClass = '';
            if (winActive) {
                activeClass = (!winActive.classList.contains('minimized')) ? ' active-app-dock' : ' minimized-app-dock';
            }
            let isGame = id.startsWith('cloud_') || (APPS[id] && APPS[id].is3rdParty);
            let gameClass = isGame ? ' game-dock-item' : '';
            let rawIcon = resolvedIconCache[APPS[id].icon] || APPS[id].icon;
            let imgId = 'dock-img-' + id;
            let labelText = isTaskbar ? '<span class="taskbar-app-label">' + APPS[id].title + '</span>' : '';
            dh += '<div class="dock-item' + activeClass + gameClass + '" data-id="'+id+'" onmousedown="DragSystem.start(event,this,\'dock\',\''+id+'\')" onclick="if(!DragSystem.isDragMove) { toggleApp(\''+id+'\'); handleTaskbarLabelClick(this); }" oncontextmenu="openDockCtx(event, \''+id+'\')"><div class="app-icon-wrap"><img class="app-icon-dark" id="' + imgId + '" src="' + rawIcon + '"><img class="app-icon-bright-layer" id="' + imgId + '-bright" src="' + rawIcon + '"></div>' + labelText + '</div>';
        }
    });

    if (sysConfig.showRecentDockApps !== false) {
        let openWins = document.querySelectorAll('#windows-layer .window');
        let unpinnedRunning = [];
        openWins.forEach(w => {
            let winId = w.id.replace('win-', '');
            if (winId !== 'figure-cloud' && winId !== 'figurex' && APPS[winId] && !dockOrder.includes(winId) && !unpinnedRunning.includes(winId)) {
                unpinnedRunning.push(winId);
            }
        });

        if (unpinnedRunning.length > 0) {
            dh += '<div class="dock-sep unpinned-dock-sep"></div>';
            unpinnedRunning.forEach(uId => {
                let winActive = document.getElementById('win-' + uId);
                let activeClass = '';
                if (winActive) {
                    activeClass = (!winActive.classList.contains('minimized')) ? ' active-app-dock' : ' minimized-app-dock';
                }
                let rawIcon = resolvedIconCache[APPS[uId].icon] || APPS[uId].icon;
                let imgId = 'dock-img-' + uId;
                let labelText = isTaskbar ? '<span class="taskbar-app-label">' + APPS[uId].title + '</span>' : '';
                dh += '<div class="dock-item unpinned-dock-item' + activeClass + '" data-id="'+uId+'" onclick="if(!DragSystem.isDragMove) { toggleApp(\''+uId+'\'); handleTaskbarLabelClick(this); }" oncontextmenu="openDockCtx(event, \''+uId+'\')"><div class="app-icon-wrap"><img class="app-icon-dark" id="' + imgId + '" src="' + rawIcon + '"><img class="app-icon-bright-layer" id="' + imgId + '-bright" src="' + rawIcon + '"></div>' + labelText + '</div>';
            });
        }
    }
    
    if(dk) dk.innerHTML = dh;
    populateDrawer();
}

function handleTaskbarLabelClick(itemEl) {
    if (!sysConfig.windowsTaskbarMode) return;
    let label = itemEl.querySelector('.taskbar-app-label');
    if (!label) return;
    if (label.scrollWidth > label.clientWidth) {
        label.classList.add('animate-scroll');
        setTimeout(() => label.classList.remove('animate-scroll'), 4500);
    }
}

function Hubertupdateactivdockk() {
    let items = document.querySelectorAll('#dock-container .dock-item[data-id]');
    let fpsWrapper = document.getElementById('fps-counter-wrapper');
    let shouldHideFPS = false;
    let hasFullscreenWin = false;

    items.forEach(item => {
        let id = item.getAttribute('data-id');
        let win = document.getElementById('win-' + id);
        item.classList.remove('active-app-dock', 'minimized-app-dock');
        if (win) {
            if (!win.classList.contains('minimized')) {
                item.classList.add('active-app-dock');
                if (APPS[id] && (APPS[id].isOverFPS === true || APPS[id].overFPS === true)) {
                    shouldHideFPS = true;
                }
                if (!win.classList.contains('small-mode')) {
                    hasFullscreenWin = true;
                }
            } else {
                item.classList.add('minimized-app-dock');
            }
        }
    });

    if (fpsWrapper && isDesktopActive) {
        fpsWrapper.style.display = shouldHideFPS ? 'none' : 'block';
    }

    let bV = document.getElementById('bg-video');
    if (bV && !sysConfig.optBg && !sysConfig.performanceMode) {
        if (hasFullscreenWin) {
            if (!bV.paused) bV.pause();
        } else {
            if (bV.paused && isDesktopActive && bV.style.display !== 'none') {
                bV.play().catch(e=>{});
            }
        }
    }
}

function openDockCtx(e, id) {
    e.preventDefault(); e.stopPropagation();
    hideAllCtx();
    activeCtxId = id;
    let m = document.getElementById('dock-ctx-menu');
    if (!m) return;

    let win = document.getElementById('win-' + id);
    let openBtn = document.getElementById('ctx-dock-open');
    let minBtn = document.getElementById('ctx-dock-min');
    let closeBtn = document.getElementById('ctx-dock-close');
    let winSep = document.getElementById('ctx-dock-win-sep');
    let unpinBtn = document.getElementById('ctx-unpin-app');
    let pinBtn = document.getElementById('ctx-pin-dock-app');
    let delBtn = document.getElementById('ctx-delete-dock-app');

    if (win) {
        if (winSep) winSep.style.display = 'block';
        if (closeBtn) {
            closeBtn.style.display = 'flex';
            closeBtn.onclick = function() {
                closeWindow(id);
                hideAllCtx();
            };
        }
        if (win.classList.contains('minimized')) {
            if (openBtn) {
                openBtn.style.display = 'flex';
                openBtn.innerHTML = '<i class="fas fa-window-restore"></i> Restore App';
                openBtn.onclick = function() {
                    toggleApp(id);
                    hideAllCtx();
                };
            }
            if (minBtn) minBtn.style.display = 'none';
        } else {
            if (openBtn) openBtn.style.display = 'none';
            if (minBtn) {
                minBtn.style.display = 'flex';
                minBtn.onclick = function() {
                    minimizeWindow(id);
                    hideAllCtx();
                };
            }
        }
    } else {
        if (winSep) winSep.style.display = 'none';
        if (closeBtn) closeBtn.style.display = 'none';
        if (minBtn) minBtn.style.display = 'none';
        if (openBtn) {
            openBtn.style.display = 'flex';
            openBtn.innerHTML = '<i class="fas fa-external-link-alt"></i> Open App';
            openBtn.onclick = function() {
                toggleApp(id);
                hideAllCtx();
            };
        }
    }

    let isPinned = APPS[id] && APPS[id].pinned;
    if (unpinBtn) {
        unpinBtn.style.display = isPinned ? 'flex' : 'none';
        unpinBtn.onclick = function() {
            if (APPS[id]) {
                APPS[id].pinned = false;
                dockOrder = dockOrder.filter(k => k !== id);
                syncPins(); renderUI();
            }
            hideAllCtx();
        };
    }
    if (pinBtn) {
        pinBtn.style.display = !isPinned ? 'flex' : 'none';
        pinBtn.onclick = function() {
            if (APPS[id]) {
                APPS[id].pinned = true;
                if (!dockOrder.includes(id)) dockOrder.push(id);
                syncPins(); renderUI();
            }
            hideAllCtx();
        };
    }

    if (delBtn) {
        let app = APPS[id];
        if (app && (app.is3rdParty || app.Detelable !== false)) {
            delBtn.style.display = 'flex';
            delBtn.onclick = function() {
                Hubertdeleteappnn(id);
                hideAllCtx();
            };
        } else {
            delBtn.style.display = 'none';
        }
    }

    m.style.display = 'block';
    let posX = e.pageX;
    let posY = e.pageY;
    if (posY + 160 > window.innerHeight) posY = window.innerHeight - 170;
    if (posX + 200 > window.innerWidth) posX = window.innerWidth - 200;
    m.style.left = posX + 'px';
    m.style.top = posY + 'px';
}

function openDrawerCtx(e, id) {
    e.preventDefault(); e.stopPropagation();
    hideAllCtx();
    activeCtxId = id;
    let m = document.getElementById('drawer-ctx-menu');
    let delBtn = document.getElementById('ctx-delete-drawer-app');
    if (m) {
        if (delBtn) {
            let app = APPS[id];
            if (app && (app.is3rdParty || app.Detelable !== false)) {
                delBtn.style.display = 'flex';
                delBtn.onclick = function() {
                    Hubertdeleteappnn(id);
                    hideAllCtx();
                };
            } else {
                delBtn.style.display = 'none';
            }
        }
        m.style.display = 'block';
        let posX = e.pageX;
        let posY = e.pageY;
        if (posY + 130 > window.innerHeight) {
            posY = window.innerHeight - 140;
        }
        if (posX + 210 > window.innerWidth) {
            posX = window.innerWidth - 210;
        }
        m.style.left = posX + 'px';
        m.style.top = posY + 'px';
        m.setAttribute('data-target-id', id);
    }
}

document.getElementById('ctx-pin-app').onclick = function(e) {
    e.stopPropagation();
    let id = document.getElementById('drawer-ctx-menu').getAttribute('data-target-id');
    if(id && APPS[id] && id !== 'figure-cloud' && id !== 'figurex') {
        let pinCount = 0;
        for (let key in APPS) {
            if (APPS[key].pinned && key !== 'figure-cloud' && key !== 'figurex') pinCount++;
        }
        if (pinCount >= 10) {
            Hubertshownotiieee("Dock Limit Reached", "You have 10 apps pinned. Please unpin an app, and then you can pin the app you want.", "settings");
            hideAllCtx();
            return;
        }
        APPS[id].pinned = true;
        if (!dockOrder.includes(id)) dockOrder.push(id);
        syncPins(); renderUI();
    }
    hideAllCtx();
}

document.getElementById('ctx-unpin-app').onclick = function() {
    if(activeCtxId && APPS[activeCtxId]) {
        APPS[activeCtxId].pinned = false;
        dockOrder = dockOrder.filter(k => k !== activeCtxId);
        syncPins(); renderUI();
    }
    hideAllCtx();
}

function hideAllCtx() {
    let mns = ['app-context-menu','desktop-context-menu','drawer-ctx-menu','dock-ctx-menu','widget-context-menu','sidebar-context-menu'];
    for(let i=0; i<mns.length; i++) {
        let m = document.getElementById(mns[i]);
        if(m) m.style.display = 'none';
    }
    document.querySelectorAll('.win-options-dropdown.open').forEach(d => {
        d.classList.remove('open');
        let w = d.closest('.window');
        if (w && !w.classList.contains('small-mode') && !w.matches(':hover')) {
            w.classList.remove('hover-header-active');
        }
    });
}
document.addEventListener('click', hideAllCtx);

document.addEventListener('keydown', function(e) {
    if(bootActive && e.key === 'Enter' && document.getElementById('boot-layer').style.display !== 'none') {
        if (e.repeat) return;
        enterCount++;
        if(enterCount >= 2) {
            e.preventDefault();
            e.stopImmediatePropagation();
            enterCount = 0;
            skipBootSequence();
            return;
        }
        setTimeout(function(){ enterCount = 0; }, 500);
    }
    if(e.key && sysConfig.panicKey && e.key.toLowerCase() === sysConfig.panicKey.toLowerCase()) {
        window.location.href = "https://google.com";
    }
});

function startBootSequence() {
    let cb = document.getElementById('boot-content');
    let bv = document.getElementById('boot-video');
    cb.style.display = 'none';
    bv.style.display = 'block';
    bv.muted = false; bv.volume = 1.0;
    
    bv.src = sysConfig.shortBoot ? "Videos/QuickBoot.mp4" : "Videos/Boot.mp4";
    bv.load();
    
    let p = bv.play();
    if(p !== undefined) {
        p.catch(function() { 
            bv.muted = true; 
            bv.play().catch(function() {
                skipBootSequence();
            }); 
        });
    }
    bv.onended = function() { if(bootActive) skipBootSequence(); };
    bv.onerror = function() { if(bootActive) skipBootSequence(); };
}

function skipBootSequence() {
    if(!bootActive) return;
    bootActive = false;
    lastLockEnteredAt = Date.now();
    let lay = document.getElementById('boot-layer');
    let bv = document.getElementById('boot-video');
    if(bv) {
        bv.pause();
        bv.style.display = 'none';
    }
    
    if(lay) {
        lay.style.opacity = '0';
        let scr = document.getElementById('lock-screen');
        if (scr) {
            scr.classList.remove('slide-up');
            scr.classList.add('active');
        }
        if (window.FOSLock && window.FOSLock.onShowLockScreen) window.FOSLock.onShowLockScreen();
        let lv = document.getElementById('lock-video');
        let useWallpaper = !(window.FOSLock && window.FOSLock.isCanvasBackdrop && window.FOSLock.isCanvasBackdrop());
        if(lv && useWallpaper && lv.style.display !== 'none' && !sysConfig.performanceMode) lv.play().catch(e=>{});
        setTimeout(function() { lay.style.display = 'none'; }, 600);
        updateClock();
    }
}

var welcomeShown = false;
window.unlockSystem = function(forceFromLock) {
    if (isMovingWidget) return;
    let scr = document.getElementById('lock-screen');
    if (!scr || !scr.classList.contains('active')) return;

    if (!forceFromLock && window.FOSLock && window.FOSLock.isLockedWithSecurity && window.FOSLock.isLockedWithSecurity()) {
        window.FOSLock.promptAuth();
        return;
    }
    
    scr.classList.add('slide-up');
    setTimeout(function() {
        scr.classList.remove('active');
        isDesktopActive = true;
        let lv = document.getElementById('lock-video');
        if (lv) lv.pause();
        
        let fpsWrapper = document.getElementById('fps-counter-wrapper');
        if (fpsWrapper) fpsWrapper.style.display = 'block';

        let bV = document.getElementById('bg-video');
        if(bV && !sysConfig.optBg && !sysConfig.performanceMode) {
            bV.play().catch(e=>{});
        }
        if(!welcomeShown) {
            Hubertshownotiieee("Figure OS v3", "System loaded.", "settings");
            welcomeShown = true;
        }
        Hubertsessionprompteee();

        if (pendingPostUnlockAction === 'open_settings_wallpapers') {
            pendingPostUnlockAction = null;
            pendingPostUnlockApp = null;
            try { localStorage.setItem('figure_settings_open_tab', 'wallpapers'); } catch(e) {}
            openWindow('settings');
            setTimeout(() => {
                let sf = document.getElementById('frame-settings');
                if (sf && sf.contentWindow) {
                    try { sf.contentWindow.postMessage({ type: 'OPEN_SETTINGS_TAB', tab: 'wallpapers' }, '*'); } catch(e) {}
                }
            }, 250);
        } else if (pendingPostUnlockApp) {
            let appToOpen = pendingPostUnlockApp;
            pendingPostUnlockApp = null;
            toggleApp(appToOpen);
        }
    }, 600);
    resetIdle();
};

window.Hubertopenlockquickappnn = function(appId) {
    if (window.FOSLock && window.FOSLock.isLockedWithSecurity && window.FOSLock.isLockedWithSecurity()) {
        pendingPostUnlockApp = appId;
        let targetApp = APPS[appId] || HIDDEN_INTERNAL_APPS[appId];
        window.FOSLock.promptAuth('Unlock to open ' + (targetApp ? targetApp.title : 'app'));
        return;
    }
    pendingPostUnlockApp = appId;
    unlockSystem(true);
};

function applyMediaToElements(url, vidEl, imgEl, isBg) {
    if(!url) return;
    let absUrl = getAbsoluteMediaUrl(url);
    let isI = absUrl.match(/\.(png|jpg|jpeg|gif|webp)$/i);
    
    if(isI) {
        if(vidEl) {
            vidEl.style.display = 'none';
            vidEl.pause();
            delete vidEl.dataset.loadedSrc;
        }
        if(imgEl) {
            imgEl.style.display = 'block';
            if (imgEl.src !== absUrl) imgEl.src = absUrl;
        }
    } else {
        if(imgEl) {
            imgEl.style.display = 'none';
        }
        if(vidEl) {
            vidEl.style.display = sysConfig.performanceMode ? 'none' : 'block';
            vidEl.loop = sysConfig.wpLoop;
            vidEl.muted = true;
            vidEl.playsInline = true;
            vidEl.setAttribute('autoplay', 'true');
            vidEl.setAttribute('muted', 'true');
            if (sysConfig.wpLoop) vidEl.setAttribute('loop', 'true');
            else vidEl.removeAttribute('loop');
            vidEl.setAttribute('playsinline', 'true');
            vidEl.setAttribute('preload', 'auto');

            if (vidEl.dataset.loadedSrc === absUrl) {
                if(!sysConfig.performanceMode) {
                    if(isBg && isDesktopActive && !sysConfig.optBg && vidEl.paused) vidEl.play().catch(e=>{});
                    if(!isBg && document.getElementById('lock-screen').classList.contains('active') && !(window.FOSLock && window.FOSLock.isCanvasBackdrop && window.FOSLock.isCanvasBackdrop()) && vidEl.paused) vidEl.play().catch(e=>{});
                }
                return;
            }

            vidEl.dataset.loadedSrc = absUrl;
            vidEl.src = absUrl;
            vidEl.load();
            
            vidEl.oncanplay = function() {
                if(!sysConfig.performanceMode) {
                    if(isBg && isDesktopActive && !sysConfig.optBg) vidEl.play().catch(e=>{});
                    if(!isBg && document.getElementById('lock-screen').classList.contains('active') && !(window.FOSLock && window.FOSLock.isCanvasBackdrop && window.FOSLock.isCanvasBackdrop())) vidEl.play().catch(e=>{});
                }
            };
        }
    }
}

function initWallpapers() {
    let bV = document.getElementById('bg-video'); let bI = document.getElementById('bg-img');
    let lV = document.getElementById('lock-video'); let lI = document.getElementById('lock-img');

    let customWps = {};
    try {
        customWps = JSON.parse(localStorage.getItem('figure_custom_wallpapers')) || {};
    } catch(e) {}
    for (let k in customWps) {
        wallpaperRegistry[k] = customWallpapers[k];
    }

    let homeKey = sysConfig.homeWallpaper || 'Default';
    if (!wallpaperRegistry[homeKey]) {
        if (homeKey.startsWith('http://') || homeKey.startsWith('https://') || homeKey.startsWith('blob:')) {
            wallpaperRegistry[homeKey] = { id: homeKey, name: 'Custom Wallpaper', url: homeKey, locked: false };
            saveCustomWallpaper(homeKey, wallpaperRegistry[homeKey]);
        } else {
            homeKey = 'Default';
            sysConfig.homeWallpaper = 'Default';
            try {
                localStorage.setItem('figure_sys_config', JSON.stringify(sysConfig));
            } catch(e) {}
        }
    }

    let lockKey = sysConfig.lockWallpaper || 'green';
    if (!wallpaperRegistry[lockKey]) {
        if (lockKey.startsWith('http://') || lockKey.startsWith('https://') || lockKey.startsWith('blob:')) {
            wallpaperRegistry[lockKey] = { id: lockKey, name: 'Custom Wallpaper', url: lockKey, locked: false };
            saveCustomWallpaper(lockKey, wallpaperRegistry[lockKey]);
        } else {
            lockKey = 'green';
            sysConfig.lockWallpaper = 'green';
            try {
                localStorage.setItem('figure_sys_config', JSON.stringify(sysConfig));
            } catch(e) {}
        }
    }

    if (wallpaperRegistry[homeKey]) {
        let url = getAbsoluteMediaUrl(wallpaperRegistry[homeKey].url);
        applyMediaToElements(url, bV, bI, true);
    }

    if (wallpaperRegistry[lockKey]) {
        let url = getAbsoluteMediaUrl(wallpaperRegistry[lockKey].url);
        applyMediaToElements(url, lV, lI, false);
    }
    
    updateWallpaperLoop();
    let wChk = document.getElementById('wp-loop-chk');
    if(wChk) wChk.checked = sysConfig.wpLoop;
}

function updateWallpaperLoop() {
    let bV = document.getElementById('bg-video'); let lV = document.getElementById('lock-video');
    if(bV) bV.loop = sysConfig.wpLoop;
    if(lV) lV.loop = sysConfig.wpLoop;
    if(!sysConfig.optBg && !sysConfig.performanceMode && isDesktopActive && bV && bV.paused && bV.style.display !== 'none') bV.play().catch(e=>{});
}

function updateClock() {
    let n = new Date();
    let hDay = document.getElementById('lbl-day');
    let hLive = document.getElementById('hud-live-time');

    if (window.FOSLock && window.FOSLock.getCurrentParts) {
        let p = window.FOSLock.getCurrentParts(n);
        if (hDay) hDay.innerText = p.weekdayUpper;
        if (hLive) hLive.innerText = p.inline + (p.ampm ? ' ' + p.ampm : '');
        window.FOSLock.updateClocks();
        return;
    }

    let fullDays = ['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];
    let use24 = !!sysConfig.use24h;
    let rawHrs = n.getHours();
    let min = n.getMinutes().toString().padStart(2, '0');
    let timeText = use24
        ? (rawHrs.toString().padStart(2, '0') + ':' + min)
        : (((rawHrs % 12) || 12).toString() + ':' + min + (rawHrs >= 12 ? ' PM' : ' AM'));
    if(hDay) hDay.innerText = fullDays[n.getDay()];
    if(hLive) hLive.innerText = timeText;
}
setInterval(updateClock, 1000);

var idleTime = 0;
function resetIdle() { idleTime = 0; }
document.addEventListener('mousemove', resetIdle);
document.addEventListener('keypress', resetIdle);

setInterval(function() {
    let scr = document.getElementById('lock-screen');
    if (!scr) return;
    idleTime++;
    
    let lockLimit = 60;
    if (typeof sysConfig.idleLockDuration === 'number' && sysConfig.idleLockDuration > 0) {
        lockLimit = sysConfig.idleLockDuration;
    }

    if(sysConfig.idleLock && idleTime >= lockLimit && !scr.classList.contains('active') && !bootActive) {
        if(isMediaPlaying) {
            idleTime = 0; 
        } else {
            isDesktopActive = false;
            lastLockEnteredAt = Date.now();
            scr.classList.remove('slide-up');
            scr.classList.add('active');
            if (window.FOSLock && window.FOSLock.onShowLockScreen) window.FOSLock.onShowLockScreen();
            let bv = document.getElementById('bg-video');
            if (bv) bv.pause();
            let fpsWrapper = document.getElementById('fps-counter-wrapper');
            if (fpsWrapper) fpsWrapper.style.display = 'none';
            let lv = document.getElementById('lock-video');
            let useWallpaper = !(window.FOSLock && window.FOSLock.isCanvasBackdrop && window.FOSLock.isCanvasBackdrop());
            if(lv && useWallpaper && lv.style.display !== 'none' && !sysConfig.performanceMode) lv.play().catch(e=>{});
        }
    }
}, 1000);

window.launchLastPlayed = function() { toggleApp('files'); };
window.resumeSpotify = function() { toggleApp('term'); };

function updateSidebarData() {
    try {
        let ps = JSON.parse(localStorage.getItem('ps_purchased'));
        if(ps && ps.length > 0) document.getElementById('last-game-name').innerText = "V3 Space Loaded";
        let sp = JSON.parse(localStorage.getItem('cinify_cache'));
        if(sp) {
            let k = Object.keys(sp);
            if(k.length > 0) {
                let track = sp[k[k.length-1]];
                updateSpotifyPlaybackUI(track);
            }
        }
    } catch(e) {}
}
setInterval(updateSidebarData, 5000);

function updateSpotifyPlaybackUI(track) {
    if (!track) return;
    spotifyIsActive = true;
    let trackName = track.title || "Liked Song";
    let artistName = track.artist || "Spotify";
    let coverUrl = track.cover || "https://cdn.pixabay.com/photo/2016/10/22/00/15/spotify-1759471_1280.jpg";

    let tEl = document.getElementById('spotify-track-name');
    let aEl = document.getElementById('spotify-artist-name');
    let miniTitle = document.getElementById('tb-spotify-title');
    let miniSub = document.getElementById('tb-spotify-sub');

    if (tEl) tEl.innerText = trackName;
    if (aEl) aEl.innerText = artistName;
    if (miniTitle) miniTitle.innerText = trackName;
    if (miniSub) miniSub.innerText = artistName;

    HubertProxyFetch(coverUrl, function(resUrl) {
        let el = document.getElementById('spotify-album-art');
        let miniArt = document.getElementById('tb-spotify-art');
        if (el) el.src = resUrl;
        if (miniArt) miniArt.src = resUrl;
    });

    updateTaskbarSpotifyVisibility();
}

function updateTaskbarSpotifyVisibility() {
    let mini = document.getElementById('taskbar-spotify-mini');
    if (!mini) return;
    let isTaskbar = sysConfig.windowsTaskbarMode || false;
    mini.style.display = (isTaskbar && spotifyIsActive) ? 'flex' : 'none';
}

window.Huberttogglespotifyplaybacknn = function() {
    let iframes = document.querySelectorAll('iframe');
    iframes.forEach(f => {
        try {
            f.contentWindow.postMessage({ type: 'SPOTIFY_TOGGLE_PLAY' }, '*');
        } catch(e) {}
    });
};

var currentDrawerPage = 0;

function populateDrawer() {
    let slidesContainer = document.getElementById('drawer-pages-slides');
    let dotsContainer = document.getElementById('drawer-dots');
    if (!slidesContainer) return;
    
    slidesContainer.innerHTML = '';
    if (dotsContainer) dotsContainer.innerHTML = '';
    
    let allKeys = Object.keys(APPS).filter(k => k !== 'figure-cloud' && k !== 'figurex' && !removedLegacyApps.includes(k));
    let pages = {};
    
    allKeys.forEach((key, index) => {
        let pNum = Math.floor(index / 20) + 1;
        if (!pages[pNum]) pages[pNum] = [];
        pages[pNum].push({ key: key, app: APPS[key] });
    });
    
    let activePages = Object.keys(pages).map(Number).filter(p => pages[p] && pages[p].length > 0).sort((a,b) => a - b);
    if (activePages.length === 0) activePages = [1];
    let maxPage = activePages.length;
    
    if (currentDrawerPage >= maxPage) {
        currentDrawerPage = Math.max(0, maxPage - 1);
    }
    
    slidesContainer.style.transform = `translateX(-${currentDrawerPage * 100}%)`;
    
    let currentPinnedCount = dockOrder.filter(k => (APPS[k] && APPS[k].pinned) || k.startsWith('folder_')).length;
    
    activePages.forEach((p, pageIdx) => {
        let pageWrapper = document.createElement('div');
        pageWrapper.className = 'drawer-page-slide';
        pageWrapper.style.width = '100%';
        pageWrapper.style.minWidth = '100%';
        pageWrapper.style.flexShrink = '0';
        pageWrapper.style.display = 'flex';
        pageWrapper.style.justifyContent = 'center';

        let pageDiv = document.createElement('div');
        pageDiv.style.display = 'grid';
        pageDiv.style.gridTemplateColumns = 'repeat(auto-fill, minmax(90px, 1fr))';
        pageDiv.style.gap = '26px';
        pageDiv.style.gridAutoRows = 'max-content';
        pageDiv.style.alignContent = 'start';
        pageDiv.style.width = '100%';
        pageDiv.style.maxWidth = '900px';
        pageDiv.style.margin = '0 auto';
        pageDiv.style.padding = '14px 10px';
        pageDiv.style.overflow = 'visible';
        
        let appsInPage = pages[p] || [];
        appsInPage.forEach(item => {
            let key = item.key;
            let a = item.app;
            let d = document.createElement('div');
            d.className = 'drawer-item';
            d.dataset.id = key;
            let imgId = 'drawer-img-' + key;
            let rawIcon = resolvedIconCache[a.icon] || a.icon;
            
            let isPinned = !!a.pinned;
            let isDisabled = !isPinned && currentPinnedCount >= 10;
            let pinClass = isPinned ? ' pinned-state' : (isDisabled ? ' pin-disabled' : '');
            
            d.innerHTML = `
                <div class="drawer-pin-btn${pinClass}" title="${isPinned ? 'Unpin from dock' : (isDisabled ? 'Dock full (10 max)' : 'Pin to dock')}" onclick="event.stopPropagation(); window.Hubertpinnedclickfromdrawer('${key}')">
                    <i class="fas fa-thumbtack"></i>
                </div>
                <div class="app-icon-wrap">
                    <img class="app-icon-dark" id="${imgId}" src="${rawIcon}" style="pointer-events:none;">
                    <img class="app-icon-bright-layer" id="${imgId}-bright" src="${rawIcon}" style="pointer-events:none;">
                </div>
                <span>${a.title}</span>
            `;

            d.onmousedown = function(e) { DragSystem.start(e, this, 'drawer', this.dataset.id); };
            d.onclick = function(e) { if(!DragSystem.isDragMove && !isDrawerDragging) { toggleApp(this.dataset.id); toggleAppDrawer(); } };
            d.oncontextmenu = function(e) { openDrawerCtx(e, this.dataset.id); }
            pageDiv.appendChild(d);
        });
        
        pageWrapper.appendChild(pageDiv);
        slidesContainer.appendChild(pageWrapper);
        
        if (dotsContainer && maxPage > 1) {
            let dot = document.createElement('div');
            dot.className = 'drawer-page-dot';
            dot.style.width = '8px';
            dot.style.height = '8px';
            dot.style.borderRadius = '50%';
            dot.style.background = (pageIdx === currentDrawerPage) ? 'var(--accent-color, #fff)' : 'rgba(255,255,255,0.2)';
            dot.style.cursor = 'pointer';
            dot.onclick = () => {
                Hubertsetdrawerpagenn(pageIdx);
            };
            dotsContainer.appendChild(dot);
        }
    });
}

window.Hubertsetdrawerpagenn = function(pageIndex) {
    let allKeys = Object.keys(APPS).filter(k => k !== 'figure-cloud' && k !== 'figurex' && !removedLegacyApps.includes(k));
    let maxPage = Math.ceil(allKeys.length / 20) || 1;
    if (pageIndex >= maxPage) {
        pageIndex = Math.max(0, maxPage - 1);
    }
    if (pageIndex < 0) pageIndex = 0;
    currentDrawerPage = pageIndex;
    let slides = document.getElementById('drawer-pages-slides');
    if (slides) {
        slides.style.transform = `translateX(-${pageIndex * 100}%)`;
    }
    let dots = document.querySelectorAll('.drawer-page-dot');
    dots.forEach((dot, idx) => {
        dot.style.background = (idx === pageIndex) ? 'var(--accent-color, #fff)' : 'rgba(255,255,255,0.2)';
    });
};

function filterDrawer(val) {
    let searchRes = document.getElementById('drawer-search-results');
    let pageWrap = document.getElementById('drawer-pages-wrapper');
    let dots = document.getElementById('drawer-dots');
    let q = val.trim().toLowerCase();
    
    if (q.length > 0) {
        if (pageWrap) pageWrap.style.display = 'none';
        if (dots) dots.style.display = 'none';
        if (searchRes) {
            searchRes.style.display = 'grid';
            searchRes.innerHTML = '';
            let matches = Object.keys(APPS).filter(k => k !== 'figure-cloud' && k !== 'figurex' && !removedLegacyApps.includes(k) && APPS[k].title.toLowerCase().includes(q));
            if (matches.length === 0) {
                searchRes.innerHTML = '<div style="color:#666; font-size:13px; text-align:center; grid-column: 1 / -1; padding:20px;">No matching apps found.</div>';
            } else {
                let currentPinnedCount = dockOrder.filter(k => (APPS[k] && APPS[k].pinned) || k.startsWith('folder_')).length;
                matches.forEach(key => {
                    let a = APPS[key];
                    let d = document.createElement('div');
                    d.className = 'drawer-item';
                    d.dataset.id = key;
                    let imgId = 'drawer-search-img-' + key;
                    let rawIcon = resolvedIconCache[a.icon] || a.icon;
                    let isPinned = !!a.pinned;
                    let isDisabled = !isPinned && currentPinnedCount >= 10;
                    let pinClass = isPinned ? ' pinned-state' : (isDisabled ? ' pin-disabled' : '');
                    
                    d.innerHTML = `
                        <div class="drawer-pin-btn${pinClass}" title="${isPinned ? 'Unpin from dock' : (isDisabled ? 'Dock full (10 max)' : 'Pin to dock')}" onclick="event.stopPropagation(); window.Hubertpinnedclickfromdrawer('${key}')">
                            <i class="fas fa-thumbtack"></i>
                        </div>
                        <div class="app-icon-wrap">
                            <img class="app-icon-dark" id="${imgId}" src="${rawIcon}">
                            <img class="app-icon-bright-layer" id="${imgId}-bright" src="${rawIcon}">
                        </div>
                        <span>${a.title}</span>
                    `;
                    d.onclick = function() {
                        toggleApp(key);
                        toggleAppDrawer();
                    };
                    d.oncontextmenu = function(e) { openDrawerCtx(e, key); };
                    searchRes.appendChild(d);
                });
            }
        }
    } else {
        if (searchRes) {
            searchRes.style.display = 'none';
            searchRes.innerHTML = '';
        }
        if (pageWrap) pageWrap.style.display = 'block';
        if (dots) dots.style.display = 'flex';
        Hubertsetdrawerpagenn(currentDrawerPage);
    }
}

function toggleAppDrawer() {
    let cloud = document.getElementById('figure-cloud-scene');
    if (cloud && (cloud.classList.contains('active') || cloudScrollStage > 0)) {
        Hubertdismisscloudscenenn();
        return;
    }
    let d = document.getElementById('app-drawer');
    if(d.classList.contains('open')) {
        d.classList.remove('open');
        setTimeout(function(){ d.style.display='none'; },400);
    } else {
        d.style.display = 'flex';
        let searchInp = d.querySelector('.drawer-search-input');
        if (searchInp) {
            searchInp.value = '';
            filterDrawer('');
        }
        Hubertsetdrawerpagenn(0);
        setTimeout(function(){ 
            d.classList.add('open'); 
            checkTourStatus();
        }, 10);
    }
}

function toggleApp(id) {
    let targetApp = APPS[id] || HIDDEN_INTERNAL_APPS[id];
    if (!targetApp) return;

    let w = document.getElementById('win-' + id);
    if(w) {
        if(w.classList.contains('minimized')) {
            w.classList.remove('minimized');
            w.classList.add('active');
            w.style.zIndex = ++highestZ;
            activeWindowId = id;
            startImmersiveMode(w);
        } else if(activeWindowId === id) minimizeWindow(id);
        else {
            w.style.zIndex = ++highestZ; activeWindowId = id; startImmersiveMode(w);
        }
    } else {
        openWindow(id);
    }
    renderUI();
    Hubertupdateactivdockk();
}

window.Hubertrestoresizenn = function(id) {
    let w = document.getElementById('win-' + id);
    if (!w) return;
    w.style.zIndex = ++highestZ;
    activeWindowId = id;
    if (w.classList.contains('small-mode')) {
        w.classList.remove('small-mode', 'snapped-left', 'snapped-right');
        w.style.width = '100vw';
        w.style.height = '100vh';
        w.style.left = '0px';
        w.style.top = '0px';
        startImmersiveMode(w);
    } else {
        w.classList.remove('snapped-left', 'snapped-right');
        w.classList.add('small-mode');
        w.style.width = '800px';
        w.style.height = '500px';
        w.style.left = 'calc(50vw - 400px)';
        w.style.top = 'calc(50vh - 250px)';
        startImmersiveMode(w);
    }
    Hubertupdateactivdockk();
};
function Hubertpatchiframeaudionn(winObj, targetVol) {
    if (!winObj) return;
    try {
        winObj.__figureMasterVolume = targetVol;
        if (winObj.HTMLMediaElement && !winObj.__figureAudioPatched) {
            winObj.__figureAudioPatched = true;
            const origPlay = winObj.HTMLMediaElement.prototype.play;
            winObj.HTMLMediaElement.prototype.play = function() {
                if (typeof winObj.__figureMasterVolume === 'number') {
                    this.volume = Math.max(0, Math.min(1, winObj.__figureMasterVolume));
                    this.muted = (winObj.__figureMasterVolume === 0);
                }
                return origPlay.apply(this, arguments);
            };
        }
        if (!winObj.__figureMediaList) winObj.__figureMediaList = new Set();
        if (winObj.Audio && !winObj.__figureAudioConstructorPatched) {
            winObj.__figureAudioConstructorPatched = true;
            const OrigAudio = winObj.Audio;
            winObj.Audio = function() {
                const a = new OrigAudio(...arguments);
                if (typeof winObj.__figureMasterVolume === 'number') {
                    a.volume = Math.max(0, Math.min(1, winObj.__figureMasterVolume));
                    a.muted = (winObj.__figureMasterVolume === 0);
                }
                winObj.__figureMediaList.add(a);
                return a;
            };
            winObj.Audio.prototype = OrigAudio.prototype;
        }
        const AudioCtxClass = winObj.AudioContext || winObj.webkitAudioContext;
        if (AudioCtxClass && !winObj.__figureAudioCtxPatched) {
            winObj.__figureAudioCtxPatched = true;
            if (!winObj.__figureGainNodes) winObj.__figureGainNodes = [];
            const origConnect = winObj.AudioNode.prototype.connect;
            winObj.AudioNode.prototype.connect = function(destination) {
                if (destination && destination === this.context.destination) {
                    if (!this.context.__figureMasterGain) {
                        const gain = this.context.createGain();
                        const currentVol = typeof winObj.__figureMasterVolume === 'number' ? winObj.__figureMasterVolume : 0.7;
                        gain.gain.setValueAtTime(Math.max(0, Math.min(1, currentVol)), this.context.currentTime);
                        origConnect.call(gain, this.context.destination);
                        this.context.__figureMasterGain = gain;
                        winObj.__figureGainNodes.push(gain);
                    }
                    return origConnect.call(this, this.context.__figureMasterGain);
                }
                return origConnect.apply(this, arguments);
            };
        }
    } catch(e) {}
}

function Hubertapplyaudiovolume(winEl, vol) {
    if (!winEl) return;
    let winId = winEl.id.replace('win-', '');
    appVolumeLevels[winId] = vol;
    let iframe = winEl.querySelector('iframe');
    if (!iframe) return;

    function adjustWin(wObj) {
        if (!wObj) return;
        try {
            Hubertpatchiframeaudionn(wObj, vol);
            wObj.postMessage({ type: 'SET_VOLUME', volume: vol, value: vol }, '*');
            wObj.postMessage({ type: 'VOLUME_CHANGE', volume: vol, value: vol }, '*');
            wObj.postMessage({ type: 'volume', volume: vol, value: vol }, '*');

            if (wObj.__figureGainNodes) {
                wObj.__figureGainNodes.forEach(g => {
                    try {
                        g.gain.setValueAtTime(Math.max(0, Math.min(1, vol)), g.context.currentTime);
                    } catch(eg) {}
                });
            }
            if (wObj.__figureMediaList) {
                wObj.__figureMediaList.forEach(m => {
                    try {
                        m.volume = Math.max(0, Math.min(1, vol));
                        m.muted = (vol === 0);
                    } catch(em) {}
                });
            }
            let doc = wObj.document;
            if (doc) {
                doc.querySelectorAll('audio, video').forEach(m => {
                    try {
                        m.volume = Math.max(0, Math.min(1, vol));
                        m.muted = (vol === 0);
                    } catch(ed) {}
                });
                doc.querySelectorAll('iframe').forEach(sub => {
                    try {
                        adjustWin(sub.contentWindow);
                    } catch(esub) {}
                });
            }
        } catch(e) {}
    }

    try {
        if (iframe.contentWindow) {
            adjustWin(iframe.contentWindow);
        }
    } catch(e) {}
}

function Hubertsetupiframekeylistenernn(iframeEl, winId) {
    try {
        iframeEl.addEventListener('load', function() {
            try {
                let doc = iframeEl.contentDocument || iframeEl.contentWindow.document;
                if (doc) {
                    doc.addEventListener('keydown', function(e) {
                        if (e.altKey && (e.code === 'KeyS' || e.key.toLowerCase() === 's')) {
                            e.preventDefault();
                            window.parent.Huberttriggerassistantnn();
                        }
                        if (e.key && sysConfig.panicKey && e.key.toLowerCase() === sysConfig.panicKey.toLowerCase()) {
                            window.parent.location.href = "https://google.com";
                        }
                    });
                }
            } catch(err) {}
            
            let win = document.getElementById('win-' + winId);
            if (win) {
                let navGroup = win.querySelector('.win-nav-group');
                if (!navGroup) {
                    let headerLeft = win.querySelector('.win-header-left');
                    let iconWrap = win.querySelector('.win-app-icon-wrap');
                    if (headerLeft && iconWrap) {
                        let newNav = document.createElement('div');
                        newNav.className = 'win-nav-group';
                        newNav.innerHTML = `
                            <button class="win-nav-btn" onclick="Hubertnavwindowbacknn('${winId}', event)" title="Back"><i class="fas fa-chevron-left"></i></button>
                            <button class="win-nav-btn" onclick="Hubertnavwindowforwardnn('${winId}', event)" title="Forward"><i class="fas fa-chevron-right"></i></button>
                        `;
                        iconWrap.insertAdjacentElement('afterend', newNav);
                    }
                }
                let curV = appVolumeLevels[winId] !== undefined ? appVolumeLevels[winId] : 0.70;
                Hubertpatchiframeaudionn(iframeEl.contentWindow, curV);
                Hubertapplyaudiovolume(win, curV);
            }
            Hubertbroadcastsettingsupdatee();
        });
    } catch (err) {}
}

window.Huberttriggerassistantnn = function() {
    toggleApp('ciniai');
};

window.closeCiri = function() {
    document.body.classList.remove('ciri-active');
    window.isCiriActive = false;
};

window.openWallpaperMenu = function() {
    let menu = document.getElementById('wallpaper-menu');
    if (menu) {
        menu.style.display = 'flex';
        setTimeout(() => { menu.classList.add('open'); }, 10);
        Hubertpopulatewallpapermenun('all');
    }
};

window.Hubertclosewallpapermenuuu = function() {
    let menu = document.getElementById('wallpaper-menu');
    if (menu) {
        menu.classList.remove('open');
        setTimeout(() => { menu.style.display = 'none'; }, 250);
    }
};

function buildLiquidGeometry(p, squish) {
    const edgeX = 60;
    if (p <= 0.002) {
        return { fillD: '', strokeD: '' };
    }
    const barTop = 38;
    const barBot = 172;
    const totalWidth = (38 + squish * 4) * p;
    const outerX = edgeX - totalWidth;
    const rad = 14 * p;
    const filletR = 6 * p;
    const strokeD = `
        M ${edgeX} ${barTop - filletR}
        Q ${edgeX} ${barTop}, ${edgeX - filletR} ${barTop}
        L ${outerX + rad} ${barTop}
        Q ${outerX} ${barTop}, ${outerX} ${barTop + rad}
        L ${outerX} ${barBot - rad}
        Q ${outerX} ${barBot}, ${outerX + rad} ${barBot}
        L ${edgeX - filletR} ${barBot}
        Q ${edgeX} ${barBot}, ${edgeX} ${barBot + filletR}
    `;
    const fillD = `
        M ${edgeX} ${barTop - filletR}
        Q ${edgeX} ${barTop}, ${edgeX - filletR} ${barTop}
        L ${outerX + rad} ${barTop}
        Q ${outerX} ${barTop}, ${outerX} ${barTop + rad}
        L ${outerX} ${barBot - rad}
        Q ${outerX} ${barBot}, ${outerX + rad} ${barBot}
        L ${edgeX - filletR} ${barBot}
        Q ${edgeX} ${barBot}, ${edgeX} ${barBot + filletR}
        L ${edgeX} ${barTop - filletR}
        Z
    `;
    return { fillD, strokeD };
}

function renderSpeakerIcon(v, isUnderFill, volIcon) {
    if (!volIcon) return;
    const color = isUnderFill ? '#111217' : 'rgba(255, 255, 255, 0.7)';
    volIcon.style.color = color;
    if (v <= 0.01) {
        volIcon.innerHTML = `
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="${color}"></polygon>
            <line x1="23" y1="9" x2="17" y2="15"></line>
            <line x1="17" y1="9" x2="23" y2="15"></line>
          </svg>
        `;
    } else if (v < 0.35) {
        volIcon.innerHTML = `
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="${color}"></polygon>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
          </svg>
        `;
    } else {
        volIcon.innerHTML = `
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="${color}"></polygon>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
          </svg>
        `;
    }
}

function Hubertinitliquidvolumenn(win, id) {
    let dock = win.querySelector('.branch-dock');
    let hoverZone = win.querySelector('.left-hover-zone');
    let fillPath = win.querySelector('.liquid-fill');
    let strokePath = win.querySelector('.liquid-stroke');
    let track = win.querySelector('.bar-track');
    let fill = win.querySelector('.bar-fill');
    let volLabel = win.querySelector('.vol-label');
    let volIcon = win.querySelector('.vol-icon');
    let barBox = win.querySelector('.bar-container');

    let curentVol = appVolumeLevels[id] !== undefined ? appVolumeLevels[id] : 0.70;
    let targtVol = curentVol;
    let isDraggin = false;
    let isHover = false;
    let hoverTimer = null;

    let morphProgess = 0;
    let morphVelocity = 0;
    let targetProgess = 0;
    let tactilSquish = 0;

    function activate() {
        if (!win.classList.contains('small-mode') || win.classList.contains('vol-disabled')) return;
        clearTimeout(hoverTimer);
        isHover = true;
        targetProgess = 1;
        dock.classList.add('active');
    }

    function deactivate() {
        isHover = false;
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => {
            if (!isHover && !isDraggin) {
                targetProgess = 0;
            }
        }, 120);
    }

    hoverZone.addEventListener('mouseenter', activate);
    hoverZone.addEventListener('mouseleave', deactivate);
    dock.addEventListener('mouseenter', activate);
    dock.addEventListener('mouseleave', deactivate);

    function updateVolume(clientY) {
        const rect = track.getBoundingClientRect();
        const relative = clientY - rect.top;
        const clamped = Math.max(0, Math.min(rect.height, relative));
        targtVol = 1 - (clamped / rect.height);
        Hubertapplyaudiovolume(win, targtVol);
    }

    function releaseDrag() {
        if (isDraggin) {
            isDraggin = false;
            barBox.style.width = '22px';
            if (!isHover) {
                targetProgess = 0;
            }
        }
    }

    track.addEventListener('pointerdown', (e) => {
        isDraggin = true;
        barBox.style.width = '25px';
        activate();
        updateVolume(e.clientY);
    });

    function onPointerMove(e) {
        if (isDraggin) {
            if (e.buttons === 0 || (e.which === 0 && e.button === 0)) {
                releaseDrag();
                return;
            }
            updateVolume(e.clientY);
        }
    }

    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', releaseDrag, true);
    window.addEventListener('blur', releaseDrag);

    function loop() {
        if (!document.getElementById('win-' + id)) return;
        const tension = 260;
        const friction = 28;
        const spring = -tension * (morphProgess - targetProgess);
        const damper = -friction * morphVelocity;
        const accel = spring + damper;
        morphVelocity += accel * 0.016;
        morphProgess += morphVelocity * 0.016;

        const targtSquish = isDraggin ? 1 : 0;
        tactilSquish += (targtSquish - tactilSquish) * 0.22;
        curentVol += (targtVol - curentVol) * 0.30;

        if (morphProgess <= 0.003 && targetProgess === 0) {
            dock.classList.remove('active');
            fillPath.setAttribute('d', '');
            strokePath.setAttribute('d', '');
        } else {
            const geom = buildLiquidGeometry(Math.max(0, morphProgess), tactilSquish);
            fillPath.setAttribute('d', geom.fillD);
            strokePath.setAttribute('d', geom.strokeD);
        }

        const volumPct = Math.round(curentVol * 100);
        fill.style.height = `${volumPct}%`;
        volLabel.textContent = `${volumPct}%`;

        if (curentVol >= 0.84) {
            volLabel.style.color = '#111217';
        } else {
            volLabel.style.color = 'rgba(255, 255, 255, 0.7)';
        }

        const iconUnderFill = curentVol >= 0.18;
        renderSpeakerIcon(curentVol, iconUnderFill, volIcon);

        requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
}

window.Huberttogglevolumecontrol = function(id) {
    let win = document.getElementById('win-' + id);
    if (!win) return;
    let sw = document.getElementById('apple-switch-' + id);
    win.classList.toggle('vol-disabled');
    let isDis = win.classList.contains('vol-disabled');
    if (sw) {
        let thumb = sw.querySelector('.apple-switch-thumb');
        if (isDis) {
            sw.style.background = '#39393d';
            if (thumb) thumb.style.left = '2px';
        } else {
            sw.style.background = '#44aa52';
            if (thumb) thumb.style.left = '18px';
        }
    }
};

function openWindow(id) {
    let lay = document.getElementById('windows-layer');
    let win = document.getElementById('win-' + id);
    
    if(!win) {
        let dat = APPS[id] || HIDDEN_INTERNAL_APPS[id];
        if (!dat) {
            Hubertshownotiieee("Application Error", "App path could not be found for ID: " + id, "settings");
            return;
        }
        
        win = document.createElement('div');
        win.id = 'win-' + id;
        win.className = 'window active window-fresh-open';
        win.style.zIndex = ++highestZ;
        
        win.addEventListener('animationend', function() {
            win.classList.remove('window-fresh-open');
        }, { once: true });
        
        let isFullScreen = dat.FULlscreen !== false;
        if (isFullScreen) {
            win.classList.remove('small-mode', 'snapped-left', 'snapped-right');
            win.style.width = '100vw';
            win.style.height = '100vh';
            win.style.left = '0px';
            win.style.top = '0px';
        } else {
            win.classList.remove('snapped-left', 'snapped-right');
            win.classList.add('small-mode');
            win.style.width = '800px';
            win.style.height = '500px';
            win.style.left = 'calc(50vw - 400px)';
            win.style.top = 'calc(50vh - 250px)';
        }
        
        let rawPath = dat.path || '';
        let iframeHtml = '';
        
        if (rawPath.startsWith('data:text/html')) {
            iframeHtml = '<iframe id="frame-' + id + '" allow="autoplay; fullscreen; gamepad; focus-without-user-activation; camera; microphone; xr-spatial-tracking; clipboard-read; clipboard-write; cross-origin-isolated"></iframe>';
        } else {
            let proxiedPath = computeAppFrameSrc(id, dat);
            iframeHtml = '<iframe id="frame-' + id + '" src="' + proxiedPath + '" allow="autoplay; fullscreen; gamepad; focus-without-user-activation; camera; microphone; xr-spatial-tracking; clipboard-read; clipboard-write; cross-origin-isolated"></iframe>';
        }
        
        let navHtml = `
            <div class="win-nav-group">
                <button class="win-nav-btn" onclick="Hubertnavwindowbacknn('${id}', event)" title="Back"><i class="fas fa-chevron-left"></i></button>
                <button class="win-nav-btn" onclick="Hubertnavwindowforwardnn('${id}', event)" title="Forward"><i class="fas fa-chevron-right"></i></button>
            </div>
        `;

        let appProxyOn = isAppProxied(id, dat);
        let proxyToggleHtml = rawPath.startsWith('data:') ? '' : `
                            <div class="win-opt-item" onclick="event.stopPropagation(); HubertToggleAppProxy('${id}')">
                                <span>Use proxy</span>
                                <div class="apple-switch" id="app-proxy-switch-${id}" style="position:relative;width:34px;height:18px;background:${appProxyOn ? '#44aa52' : '#555'};border-radius:18px;cursor:pointer;transition:background 0.2s;">
                                    <div class="apple-switch-thumb" style="position:absolute;top:2px;left:${appProxyOn ? '18px' : '2px'};width:14px;height:14px;background:#ffffff;border-radius:50%;transition:left 0.2s;box-shadow:0 1px 3px rgba(0,0,0,0.4);"></div>
                                </div>
                            </div>`;

        win.innerHTML = `
            <div class="branch-dock" id="branch-dock-${id}">
                <svg class="branch-svg" viewBox="0 0 60 210">
                    <path class="liquid-fill" d=""></path>
                    <path class="liquid-stroke" d=""></path>
                </svg>
                <div class="bar-container">
                    <div class="bar-track">
                        <span class="vol-label">70%</span>
                        <div class="bar-fill"></div>
                        <div class="vol-icon"></div>
                    </div>
                </div>
            </div>
            <div class="win-hover-trigger" onmousedown="DragSystem.startWinDrag(event, '${id}')">
                <div class="win-hover-notch"></div>
            </div>
            <div class="win-header" onmousedown="DragSystem.startWinDrag(event, '${id}')">
                <div class="win-header-left">
                    <div class="win-app-icon-wrap">
                        <img src="${dat.icon}" class="win-app-icon">
                    </div>
                    ${navHtml}
                    <div class="win-title">${dat.title}</div>
                </div>
                <div class="win-header-right">
                    <div class="win-options-wrap">
                        <div class="win-options-btn" onclick="event.stopPropagation(); Huberttogglewinoptionsmenu('${id}')" title="Options">
                            <i class="fas fa-ellipsis-h"></i>
                        </div>
                        <div class="win-options-dropdown" id="win-opt-menu-${id}" onclick="event.stopPropagation()">
                            <div class="win-opt-item" onclick="event.stopPropagation(); Huberttogglevolumecontrol('${id}')">
                                <span>Volume Control</span>
                                <div class="apple-switch" id="apple-switch-${id}" style="position:relative;width:34px;height:18px;background:#44aa52;border-radius:18px;cursor:pointer;transition:background 0.2s;">
                                    <div class="apple-switch-thumb" style="position:absolute;top:2px;left:18px;width:14px;height:14px;background:#ffffff;border-radius:50%;transition:left 0.2s;box-shadow:0 1px 3px rgba(0,0,0,0.4);"></div>
                                </div>
                            </div>
                            ${proxyToggleHtml}
                            <div class="win-opt-item" onclick="Hubertreloadappwin('${id}')"><i class="fas fa-sync-alt"></i> Reload App</div>
                            <div class="win-opt-item" onclick="Hubertopenappcachemodal('${id}')"><i class="fas fa-eraser"></i> Clear Cache</div>
                            <div class="win-opt-item win-opt-danger" onclick="closeWindow('${id}')"><i class="fas fa-times"></i> Close App</div>
                        </div>
                    </div>
                    <div class="win-controls" onmousedown="event.stopPropagation()">
                        <div class="win-btn btn-min" onclick="minimizeWindow('${id}')"></div>
                        <div class="win-btn btn-restore" onclick="Hubertrestoresizenn('${id}')"></div>
                        <div class="win-btn btn-close" onclick="closeWindow('${id}')"></div>
                    </div>
                </div>
            </div>
            <div class="win-body">
                <div class="hover-hint-line"></div>
                <div class="left-hover-zone"></div>
                ${iframeHtml}
            </div>
            <div class="win-resize-handle" onmousedown="ResizeSystem.start(event, this.parentElement)"></div>
        `;
        lay.appendChild(win);
        
        Hubertinitliquidvolumenn(win, id);

        let triggerEl = win.querySelector('.win-hover-trigger');
        let headerEl = win.querySelector('.win-header');
        let dropdown = win.querySelector('.win-options-dropdown');
        let headrGraceTimer = null;

        if (triggerEl && headerEl) {
            let keepHeaderActive = function() {
                clearTimeout(headrGraceTimer);
                win.classList.add('hover-header-active');
            };

            let scheduleHeaderHide = function() {
                let d = win.querySelector('.win-options-dropdown.open');
                if (d) return;
                clearTimeout(headrGraceTimer);
                headrGraceTimer = setTimeout(() => {
                    let dCheck = win.querySelector('.win-options-dropdown.open');
                    if (!dCheck) {
                        win.classList.remove('hover-header-active');
                    }
                }, 500);
            };

            triggerEl.addEventListener('mouseenter', keepHeaderActive);
            triggerEl.addEventListener('mouseleave', scheduleHeaderHide);
            headerEl.addEventListener('mouseenter', keepHeaderActive);
            headerEl.addEventListener('mouseleave', scheduleHeaderHide);

            if (dropdown) {
                dropdown.addEventListener('mouseenter', keepHeaderActive);
                dropdown.addEventListener('mouseleave', scheduleHeaderHide);
            }
        }

        let iframeEl = win.querySelector('iframe');
        if (iframeEl) {
            if (rawPath.startsWith('data:text/html')) {
                try {
                    let encodedPart = rawPath.split(',')[1] || '';
                    let decodedHtml = decodeURIComponent(encodedPart);
                    let doc = iframeEl.contentDocument || iframeEl.contentWindow.document;
                    if (doc) {
                        doc.open();
                        doc.write(decodedHtml);
                        doc.close();
                    }
                } catch(e) {
                    iframeEl.src = rawPath;
                }
            }
            Hubertsetupiframekeylistenernn(iframeEl, id);
        }
    } else {
        win.classList.remove('minimized');
        win.classList.add('active');
        win.style.zIndex = ++highestZ;
    }
    
    activeWindowId = id;
    startImmersiveMode(win);
    Hubertupdatesessionstorageee();
    renderUI();
    Hubertupdateactivdockk();
}

window.Huberttogglewinoptionsmenu = function(id) {
    let dropdown = document.getElementById('win-opt-menu-' + id);
    if (!dropdown) return;
    let isOpen = dropdown.classList.contains('open');
    hideAllCtx();
    if (!isOpen) {
        dropdown.classList.add('open');
        let win = document.getElementById('win-' + id);
        if (win) {
            win.classList.add('hover-header-active');
        }
    }
};

window.Hubertreloadappwin = function(id) {
    hideAllCtx();
    let f = document.getElementById('frame-' + id);
    if (f) {
        try {
            f.contentWindow.location.reload();
        } catch(e) {
            f.src = f.src;
        }
    }
};

window.HubertToggleAppProxy = function(id) {
    let dat0 = APPS[id] || HIDDEN_INTERNAL_APPS[id];
    APP_PROXY[id] = !isAppProxied(id, dat0);
    try { localStorage.setItem('figure_app_proxy_v1', JSON.stringify(APP_PROXY)); } catch(e) {}
    let on = APP_PROXY[id] === true;
    let sw = document.getElementById('app-proxy-switch-' + id);
    if (sw) {
        sw.style.background = on ? '#44aa52' : '#555';
        let thumb = sw.querySelector('.apple-switch-thumb');
        if (thumb) thumb.style.left = on ? '18px' : '2px';
    }
    let dat = APPS[id] || HIDDEN_INTERNAL_APPS[id];
    let f = document.getElementById('frame-' + id);
    if (f && dat) {
        let src = computeAppFrameSrc(id, dat);
        if (src) f.src = src;
    }
};

window.Hubertnavwindowbacknn = function(id, e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    let f = document.getElementById('frame-' + id);
    if (f && f.contentWindow) {
        try {
            f.contentWindow.postMessage({ type: 'NAV_BACK' }, '*');
            f.contentWindow.history.back();
        } catch(err) {}
    }
};

window.Hubertnavwindowforwardnn = function(id, e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    let f = document.getElementById('frame-' + id);
    if (f && f.contentWindow) {
        try {
            f.contentWindow.postMessage({ type: 'NAV_FORWARD' }, '*');
            f.contentWindow.history.forward();
        } catch(err) {}
    }
};

window.Hubertopenappcachemodal = function(id) {
    hideAllCtx();
    currentCacheTargetAppId = id;
    let modal = document.getElementById('app-cache-modal');
    let msg = document.getElementById('app-cache-message');
    let appObj = APPS[id] || HIDDEN_INTERNAL_APPS[id];
    let title = appObj ? appObj.title : 'this application';
    if (msg) msg.innerText = "Are you sure you want to clear saved data and cache for " + title + "?";
    if (modal) {
        modal.style.display = 'flex';
        setTimeout(() => modal.classList.add('show-modal'), 10);
    }
};

window.Hubertdismisscacheclearnn = function() {
    let modal = document.getElementById('app-cache-modal');
    if (modal) {
        modal.classList.remove('show-modal');
        setTimeout(() => modal.style.display = 'none', 300);
    }
    currentCacheTargetAppId = null;
};

window.Hubertconfirmcacheclearnn = function() {
    if (currentCacheTargetAppId) {
        let targetId = currentCacheTargetAppId;
        let f = document.getElementById('frame-' + targetId);
        
        try {
            if (f && f.contentWindow) {
                f.contentWindow.localStorage.clear();
                f.contentWindow.sessionStorage.clear();
                if (f.contentWindow.indexedDB && f.contentWindow.indexedDB.databases) {
                    f.contentWindow.indexedDB.databases().then(dbs => {
                        dbs.forEach(db => {
                            if (db.name) f.contentWindow.indexedDB.deleteDatabase(db.name);
                        });
                    }).catch(e => {});
                }
            }
        } catch(e) {}
        
        let prefix = 'app_' + targetId + '_';
        for (let i = localStorage.length - 1; i >= 0; i--) {
            let key = localStorage.key(i);
            if (key && key.startsWith(prefix)) {
                localStorage.removeItem(key);
            }
        }
        
        if (targetId === 'appstore') {
            localStorage.removeItem('figure_appstore_cache');
            localStorage.removeItem('figure_appstore_data');
        }
        
        Hubertreloadappwin(targetId);
        Hubertshownotiieee("Cache Cleared", "Application storage has been reset.", targetId);
    }
    Hubertdismisscacheclearnn();
};

let tempWpKye = null;

window.Hubertopenwptargetmodalnn = function(k) {
    tempWpKye = k;
    let wall = wallpaperRegistry[k];
    if (!wall) return;
    
    let menu = document.getElementById('wallpaper-menu');
    let isMenuOpen = menu && menu.classList.contains('open');
    
    if (isMenuOpen) {
        let mode = 'both';
        let radios = document.getElementsByName('wpmd');
        for (let i = 0; i < radios.length; i++) {
            if (radios[i].checked) {
                mode = radios[i].value;
                break;
            }
        }
        
        let bV = document.getElementById('bg-video'); 
        let bI = document.getElementById('bg-img');
        let lV = document.getElementById('lock-video'); 
        let lI = document.getElementById('lock-img');

        if (mode === 'both' || mode === 'home') {
            applyMediaToElements(wall.url, bV, bI, true);
            updateSysSetting('homeWallpaper', k);
        }
        if (mode === 'both' || mode === 'lock') {
            applyMediaToElements(wall.url, lV, lI, false);
            updateSysSetting('lockWallpaper', k);
            if (window.FOSLock && window.FOSLock.applyBackdropSelection) {
                window.FOSLock.applyBackdropSelection('wallpaper');
            }
        }
        
        updateWallpaperLoop();
        Hubertclosewallpapermenuuu();
        return;
    }
    
    let modal = document.getElementById('wallpaper-target-modal');
    let deskPreview = document.getElementById('wp-mock-desktop-frame');
    let lockPreview = document.getElementById('wp-mock-lock-frame');
    let absoluteWallUrl = getAbsoluteMediaUrl(wall.url);
    
    if (modal && deskPreview && lockPreview) {
        let oldMedD = deskPreview.querySelectorAll('img, video');
        oldMedD.forEach(el => el.remove());
        let oldMedL = lockPreview.querySelectorAll('img, video');
        oldMedL.forEach(el => el.remove());
        
        let isI = wall.url.match(/\.(png|jpg|jpeg|gif|webp)$/i);
        
        let desktopMedia;
        if (isI) {
            desktopMedia = document.createElement('img');
            desktopMedia.src = absoluteWallUrl;
            desktopMedia.style.pointerEvents = 'none';
        } else {
            desktopMedia = document.createElement('video');
            desktopMedia.setAttribute('autoplay', 'true');
            desktopMedia.setAttribute('loop', 'true');
            desktopMedia.setAttribute('muted', 'true');
            desktopMedia.setAttribute('playsinline', 'true');
            desktopMedia.style.pointerEvents = 'none';
            desktopMedia.src = absoluteWallUrl;
        }
        deskPreview.appendChild(desktopMedia);
        
        let lockMedia;
        if (isI) {
            lockMedia = document.createElement('img');
            lockMedia.src = absoluteWallUrl;
            lockMedia.style.pointerEvents = 'none';
        } else {
            lockMedia = document.createElement('video');
            lockMedia.setAttribute('autoplay', 'true');
            lockMedia.setAttribute('loop', 'true');
            lockMedia.setAttribute('muted', 'true');
            lockMedia.setAttribute('playsinline', 'true');
            lockMedia.style.pointerEvents = 'none';
            lockMedia.src = absoluteWallUrl;
        }
        lockPreview.appendChild(lockMedia);
        
        modal.style.display = 'flex';
        setTimeout(() => modal.classList.add('show-modal'), 10);
    }
};

window.Hubertclosewptargetmodalnn = function() {
    let modal = document.getElementById('wallpaper-target-modal');
    if (modal) {
        modal.classList.remove('show-modal');
        setTimeout(() => modal.style.display = 'none', 300);
    }
};

document.getElementById('wp-set-desktop-btn').onclick = function() {
    if (tempWpKye && wallpaperRegistry[tempWpKye]) {
        let bV = document.getElementById('bg-video'); let bI = document.getElementById('bg-img');
        applyMediaToElements(wallpaperRegistry[tempWpKye].url, bV, bI, true);
        updateSysSetting('homeWallpaper', tempWpKye);
        updateWallpaperLoop();
        Hubertclosewptargetmodalnn();
    }
};

document.getElementById('wp-set-lock-btn').onclick = function() {
    if (tempWpKye && wallpaperRegistry[tempWpKye]) {
        let lV = document.getElementById('lock-video'); let lI = document.getElementById('lock-img');
        applyMediaToElements(wallpaperRegistry[tempWpKye].url, lV, lI, false);
        updateSysSetting('lockWallpaper', tempWpKye);
        if (window.FOSLock && window.FOSLock.applyBackdropSelection) {
            window.FOSLock.applyBackdropSelection('wallpaper');
        }
        updateWallpaperLoop();
        Hubertclosewptargetmodalnn();
    }
};

document.getElementById('wp-set-both-btn').onclick = function() {
    if (tempWpKye && wallpaperRegistry[tempWpKye]) {
        let bV = document.getElementById('bg-video'); let bI = document.getElementById('bg-img');
        let lV = document.getElementById('lock-video'); let lI = document.getElementById('lock-img');
        applyMediaToElements(wallpaperRegistry[tempWpKye].url, bV, bI, true);
        applyMediaToElements(wallpaperRegistry[tempWpKye].url, lV, lI, false);
        updateSysSetting('homeWallpaper', tempWpKye);
        updateSysSetting('lockWallpaper', tempWpKye);
        if (window.FOSLock && window.FOSLock.applyBackdropSelection) {
            window.FOSLock.applyBackdropSelection('wallpaper');
        }
        updateWallpaperLoop();
        Hubertclosewptargetmodalnn();
    }
};

window.toggleDesktopSize = function(l) {
    let d = document.body;
    if(l) {
        d.classList.add('desktop-large-mode');
    } else {
        d.classList.remove('desktop-large-mode');
    }
    let apps = document.querySelectorAll('.desktop-app');
    apps.forEach(app => {
        let img = app.querySelector('.d-icon');
        let folderGrid = app.querySelector('.d-folder-grid');
        if (l) {
            app.style.width = '100px';
            app.style.height = '110px';
            if (img) {
                img.style.width = '64px';
                img.style.height = '64px';
            }
            if (folderGrid) {
                folderGrid.style.width = '64px';
                folderGrid.style.height = '64px';
            }
        } else {
            app.style.width = '80px';
            app.style.height = '90px';
            if (img) {
                img.style.width = '48px';
                img.style.height = '48px';
            }
            if (folderGrid) {
                folderGrid.style.width = '48px';
                folderGrid.style.height = '48px';
            }
        }
    });
    document.getElementById('desktop-context-menu').style.display = 'none';
};

function closeWindow(id) {
    let w = document.getElementById('win-' + id);
    if(w) w.remove();
    lastClosedAppId = id;
    if(activeWindowId === id) activeWindowId = null;
    endImmersiveMode();
    Hubertupdatesessionstorageee();
    renderUI();
    Hubertupdateactivdockk();
}

function minimizeWindow(id) {
    let w = document.getElementById('win-' + id);
    if(w) {
        w.classList.add('minimized');
        w.classList.remove('active');
        if(activeWindowId === id) activeWindowId = null;
    }
    endImmersiveMode();
    renderUI();
    Hubertupdateactivdockk();
}

function startImmersiveMode(win) {
    let dw = document.getElementById('dock-wrapper');
    if (!dw) return;
    let isSmall = win && win.classList.contains('small-mode');
    let isMin = win && win.classList.contains('minimized');
    if (win && !isSmall && !isMin) {
        dw.classList.add('dock-hidden');
    } else {
        dw.classList.remove('dock-hidden');
    }
}

function endImmersiveMode() {
    let aw = document.querySelectorAll('.window.active:not(.minimized)');
    let dw = document.getElementById('dock-wrapper');
    if(!dw) return;
    let fullWin = Array.from(aw).find(w => !w.classList.contains('small-mode'));
    if(!fullWin) {
        dw.classList.remove('dock-hidden');
        if(aw.length === 0) activeWindowId = null;
        else {
            let t = aw[aw.length - 1];
            activeWindowId = t.id.replace('win-', '');
            t.style.zIndex = ++highestZ;
        }
    } else {
        activeWindowId = fullWin.id.replace('win-', '');
        fullWin.style.zIndex = ++highestZ;
        dw.classList.add('dock-hidden');
    }
}

var dockTimer;
var dWrap = document.getElementById('dock-wrapper');
var dTrig = document.getElementById('dock-trigger');
if(dWrap && dTrig) {
    dTrig.addEventListener('mouseenter', function() {
        dWrap.classList.remove('dock-hidden'); clearTimeout(dockTimer);
    });
    dWrap.addEventListener('mouseenter', function() { clearTimeout(dockTimer); });
    dWrap.addEventListener('mouseleave', function() {
        let aw = document.querySelectorAll('.window.active:not(.minimized)');
        let fullWin = Array.from(aw).find(w => !w.classList.contains('small-mode'));
        if(fullWin) dockTimer = setTimeout(function() { dWrap.classList.add('dock-hidden'); }, 800);
    });
}

var desktopLayout = [];
try {
    desktopLayout = JSON.parse(localStorage.getItem('figure_desktop_layout')) || [];
} catch(e) {}

desktopLayout = desktopLayout.filter(item => {
    if (item.type === 'app' && removedLegacyApps.includes(item.id)) return false;
    if (item.type === 'folder' && item.apps) {
        item.apps = item.apps.filter(k => !removedLegacyApps.includes(k));
        return item.apps.length > 0;
    }
    return true;
});

function saveDesktop() {
    try {
        localStorage.setItem('figure_desktop_layout', JSON.stringify(desktopLayout));
    } catch(e) {}
    Huberttriggerautosaveindicator();
    Hubertdeepdatasavenn();
    loadDesktop();
}

function loadDesktop() {
    let c = document.getElementById('desktop-area');
    let ex = document.querySelectorAll('.desktop-app');
    for(let j=0; j<ex.length; j++) ex[j].remove();
    
    let isLarge = document.body.classList.contains('desktop-large-mode');
    
    desktopLayout.forEach(function(item, idx) {
        let d = document.createElement('div');
        d.className = 'desktop-app';
        d.style.left = item.x + 'px'; d.style.top = item.y + 'px';
        d.setAttribute('data-idx', idx);
        
        if (isLarge) {
            d.style.width = '100px';
            d.style.height = '110px';
        }
        
        if(item.type === 'folder') {
            let gStyle = isLarge ? 'style="width:64px;height:64px;"' : '';
            let gH = `<div class="d-folder-grid" ${gStyle}>`;
            item.apps.slice(0, 4).forEach(function(a) { if(APPS[a] && a !== 'figure-cloud' && a !== 'figurex' && !removedLegacyApps.includes(a)) gH += '<img src="' + APPS[a].icon + '">'; });
            gH += '</div>';
            if(!item.hideName) gH += '<div class="d-label">' + (item.customName || 'Folder') + '</div>';
            d.innerHTML = gH;
            
            d.onclick = function(ev) {
                ev.stopPropagation();
                if(DragSystem.isDragMove) return;
                Hubertopenfolderpopnn(item, idx);
            };
            d.ondblclick = function(ev) {
                ev.stopPropagation();
                Hubertopenfolderpopnn(item, idx);
            };
        } else {
            let a = APPS[item.id];
            if(a && item.id !== 'figure-cloud' && item.id !== 'figurex' && !removedLegacyApps.includes(item.id)) {
                let imgStyle = isLarge ? 'style="width:64px;height:64px;"' : '';
                let appIcon = resolvedIconCache[item.customIcon || a.icon] || item.customIcon || a.icon;
                let imgId = 'desktop-img-' + idx;
                let h = `<div class="app-icon-wrap"><img id="${imgId}" src="${appIcon}" class="app-icon-dark ${isLarge ? 'd-icon' : ''}" ${imgStyle}><img id="${imgId}-bright" src="${appIcon}" class="app-icon-bright-layer ${isLarge ? 'd-icon' : ''}" ${imgStyle}></div>`;
                if(!item.hideName) h += '<div class="d-label">' + (item.customName || a.title) + '</div>';
                d.innerHTML = h;
                d.ondblclick = function(ev) { ev.stopPropagation(); toggleApp(item.id); };
            }
        }
        
        d.onmousedown = function(ev) { ev.stopPropagation(); if(ev.button === 0) DragSystem.start(ev, d, 'desktop', idx); };
        d.oncontextmenu = function(ev) {
            ev.preventDefault(); ev.stopPropagation(); hideAllCtx();
            let m = document.getElementById('app-context-menu');
            let changeIconBtn = document.getElementById('ctx-changeicon');
            if(m) {
                if (item.type === 'folder') {
                    if (changeIconBtn) changeIconBtn.style.display = 'none';
                } else {
                    if (changeIconBtn) changeIconBtn.style.display = 'flex';
                }
                m.style.display = 'block';
                let posX = ev.pageX;
                let posY = ev.pageY;
                if (posY + 160 > window.innerHeight) posY = window.innerHeight - 170;
                if (posX + 210 > window.innerWidth) posX = window.innerWidth - 210;
                m.style.left = posX + 'px';
                m.style.top = posY + 'px';
                m.setAttribute('data-target-idx', idx);
            }
        };
        if(c) c.appendChild(d);
    });
}

function Hubertopenfolderpopnn(dat, idx) {
    let view = document.getElementById('folder-view');
    let title = document.getElementById('folder-view-title');
    let grid = document.getElementById('folder-view-grid');
    if (!view || !grid) return;
    
    title.innerText = dat.customName || 'Folder';
    grid.innerHTML = '';
    
    dat.apps.forEach(function(appKey) {
        let app = APPS[appKey];
        if (app && appKey !== 'figure-cloud' && appKey !== 'figurex' && !removedLegacyApps.includes(appKey)) {
            let cell = document.createElement('div');
            cell.className = 'f-app';
            let appIcon = resolvedIconCache[app.icon] || app.icon;
            cell.innerHTML = `<img src="${appIcon}"><span>${app.title}</span>`;
            cell.onmousedown = function(e) {
                if (e.button === 0) {
                    DragSystem.start(e, cell, 'folder-app', { folderIdx: idx, appKey: appKey });
                }
            };
            cell.onclick = function(e) {
                if(!DragSystem.isDragMove) {
                    e.stopPropagation();
                    toggleApp(appKey);
                    Hubertclosefolderviewnn(null);
                }
            };
            grid.appendChild(cell);
        }
    });
    
    view.style.display = 'flex';
    setTimeout(function() {
        view.classList.add('open');
    }, 10);
}

window.Hubertclosefolderviewnn = function(e) {
    if (e && e.target.id !== 'folder-view') return;
    let view = document.getElementById('folder-view');
    if (view) {
        view.classList.remove('open');
        setTimeout(function() {
            view.style.display = 'none';
        }, 300);
    }
};

function setupAppContextMenu() {
    let m = document.getElementById('app-context-menu');
    if(!m) return;
    m.innerHTML = '<li class="ctx-item" id="ctx-rename" role="menuitem" tabindex="0"><i class="fas fa-edit fa-fw" aria-hidden="true"></i> Rename</li><li class="ctx-item" id="ctx-hidename" role="menuitem" tabindex="0"><i class="fas fa-eye-slash fa-fw" aria-hidden="true"></i> Toggle Name</li><li class="ctx-item" id="ctx-changeicon" role="menuitem" tabindex="0"><i class="fas fa-image fa-fw" aria-hidden="true"></i> Change Icon</li><li class="ctx-separator" role="separator"></li><li class="ctx-item" id="ctx-delete" role="menuitem" tabindex="0"><i class="fas fa-trash fa-fw" style="color:#aaa;" aria-hidden="true"></i> Remove</li>';
    
    document.getElementById('ctx-rename').onclick = function() {
        let i = m.getAttribute('data-target-idx');
        let nm = prompt("Enter name:", desktopLayout[i].customName || "");
        if(nm !== null) { desktopLayout[i].customName = nm.trim() === "" ? "App" : nm; saveDesktop(); }
        m.style.display = 'none';
    };
    
    document.getElementById('ctx-hidename').onclick = function() {
        let i = m.getAttribute('data-target-idx');
        desktopLayout[i].hideName = !desktopLayout[i].hideName; saveDesktop();
        m.style.display = 'none';
    };
    
    document.getElementById('ctx-changeicon').onclick = function() {
        let i = m.getAttribute('data-target-idx');
        if (desktopLayout[i] && desktopLayout[i].type === 'folder') {
            m.style.display = 'none';
            return;
        }
        let url = prompt("Enter URL:");
        if(url) { desktopLayout[i].customIcon = url; saveDesktop(); }
        m.style.display = 'none';
    };
    
    document.getElementById('ctx-delete').onclick = function() {
        let i = m.getAttribute('data-target-idx');
        desktopLayout.splice(i, 1); saveDesktop(); m.style.display = 'none';
    };
}

document.addEventListener('contextmenu', function(e) {
    let i = ['desktop-area', 'windows-layer', 'bg-video', 'bg-img', 'snow-fx', 'interactive-bg-canvas', 'desktop-widgets-layer', 'lbl-day'];
    if(i.includes(e.target.id) || e.target.tagName === 'BODY' || e.target.closest('#hud-top')) {
        e.preventDefault(); hideAllCtx();
        let m = document.getElementById('desktop-context-menu');
        let reopenItem = document.getElementById('ctx-reopen-last');
        
        if (reopenItem) {
            if (lastClosedAppId && (APPS[lastClosedAppId] || HIDDEN_INTERNAL_APPS[lastClosedAppId])) {
                let appData = APPS[lastClosedAppId] || HIDDEN_INTERNAL_APPS[lastClosedAppId];
                reopenItem.style.display = 'flex';
                reopenItem.innerHTML = `<img src="${appData.icon}" style="width:16px;height:16px;object-fit:contain;border-radius:3px;margin-right:6px;"> Reopen ${appData.title}`;
            } else {
                reopenItem.style.display = 'none';
            }
        }
        
        let sidebarToggle = document.getElementById('ctx-toggle-sidebar');
        if (sidebarToggle) {
            sidebarToggle.innerHTML = sysConfig.hideSidebar ? '<i class="fas fa-columns"></i> Show Sidebar' : '<i class="fas fa-columns"></i> Hide Sidebar';
        }
        
        if(m) {
            m.style.display = 'block';
            let x = e.pageX, y = e.pageY;
            if(x + 200 > window.innerWidth) x = window.innerWidth - 200;
            if(y + 220 > window.innerHeight) y = window.innerHeight - 230;
            m.style.left = x + 'px'; m.style.top = y + 'px';
        }
    }
});

var DragSystem = {
    dragging: false, startPos: {x:0,y:0}, sourceType: null, sourceEl: null,
    idx: null, appId: null, folderData: null, proxy: document.getElementById('drag-proxy'),
    pImg: document.getElementById('proxy-img'), badge: null,
    targetDockIdx: null,
    snapGhost: document.getElementById('snap-ghost'),
    dockSnapGhost: document.getElementById('dock-snap-ghost'),
    currentSnapType: null,
    
    init: function() {
        window.addEventListener('mousemove', e => this.move(e));
        window.addEventListener('mouseup', e => this.end(e));
    },
    
    start: function(e, el, type, id) {
        this.startPos = {x: e.clientX, y: e.clientY};
        this.sourceType = type; this.sourceEl = el; this.isDragMove = false;
        this.targetDockIdx = null;
        if(type === 'drawer' || type === 'dock') this.appId = id;
        else if(type === 'desktop') { this.idx = id; this.sourceEl.style.opacity = '0.5'; }
        else if(type === 'folder-app') { this.folderData = id; }
        document.body.classList.add('is-dragging-any');
    },

    startDockDrag: function(e) {
        if (e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        isDraggingDock = true;
        dockSnapTarget = null;
        dockDragStartPos = { x: e.clientX, y: e.clientY };
        this.sourceType = 'dock-notch';
        
        let dw = document.getElementById('dock-wrapper');
        if (dw) dw.classList.add('dragging-dock-live');
        document.body.classList.add('is-dragging-any');
    },
    
    startWinDrag: function(e, id) {
        if (e.button !== 0) return;
        let win = document.getElementById('win-' + id);
        if (!win) return;
        
        win.classList.remove('window-fresh-open');
        win.style.zIndex = ++highestZ;
        activeWindowId = id;
        Hubertupdateactivdockk();
        
        let isMax = !win.classList.contains('small-mode') && !win.classList.contains('snapped-left') && !win.classList.contains('snapped-right');
        
        this.startPos = {x: e.clientX, y: e.clientY, winX: win.offsetLeft, winY: win.offsetTop, isMax: isMax, appId: id};
        this.sourceType = 'window'; this.sourceEl = win;
        this.isDragMove = false;
        this.currentSnapType = null;
        win.classList.add('dragging-win');
        document.body.classList.add('is-dragging-any');
    },
    
    move: function(e) {
        if (isDraggingDock) {
            let x = e.clientX;
            let y = e.clientY;
            let w = window.innerWidth;
            let h = window.innerHeight;
            
            let dw = document.getElementById('dock-wrapper');
            if (dw) {
                let dX = (x - dockDragStartPos.x) * 0.45;
                let dY = (y - dockDragStartPos.y) * 0.45;
                let tilt = Math.max(-8, Math.min(8, dX * 0.08));
                
                let orient = sysConfig.barOrient || 'bottom';
                if (orient === 'bottom' || orient === 'top') {
                    dw.style.transform = `translate(calc(-50% + ${dX}px), ${dY}px) rotate(${tilt}deg) scale(0.98)`;
                } else {
                    dw.style.transform = `translate(${dX}px, calc(-50% + ${dY}px)) rotate(${tilt}deg) scale(0.98)`;
                }
            }
            
            let dGhost = document.getElementById('dock-snap-ghost');
            if (y >= h - 90) {
                dockSnapTarget = 'bottom';
                if (dGhost) dGhost.className = 'snap-dock-bottom active';
            } else if (y <= 90) {
                dockSnapTarget = 'top';
                if (dGhost) dGhost.className = 'snap-dock-top active';
            } else if (x <= 90) {
                dockSnapTarget = 'left';
                if (dGhost) dGhost.className = 'snap-dock-left active';
            } else if (x >= w - 90) {
                dockSnapTarget = 'right';
                if (dGhost) dGhost.className = 'snap-dock-right active';
            } else {
                dockSnapTarget = null;
                if (dGhost) dGhost.className = '';
            }
            return;
        }

        if(!this.sourceEl) return;
        
        if (this.sourceType === 'window') {
            let dx = e.clientX - this.startPos.x;
            let dy = e.clientY - this.startPos.y;
            
            if (this.startPos.isMax || this.sourceEl.classList.contains('snapped-left') || this.sourceEl.classList.contains('snapped-right')) {
                if (Math.abs(dy) > 4 || Math.abs(dx) > 4) {
                    this.sourceEl.classList.remove('snapped-left', 'snapped-right');
                    this.sourceEl.classList.add('small-mode');
                    this.sourceEl.style.width = '800px';
                    this.sourceEl.style.height = '500px';
                    let newLeft = Math.max(0, Math.min(window.innerWidth - 800, e.clientX - 400));
                    let newTop = Math.max(0, e.clientY - 20);
                    this.sourceEl.style.left = newLeft + 'px';
                    this.sourceEl.style.top = newTop + 'px';
                    this.startPos.isMax = false;
                    this.startPos.winX = newLeft;
                    this.startPos.winY = newTop;
                    this.startPos.x = e.clientX;
                    this.startPos.y = e.clientY;
                    endImmersiveMode();
                }
            } else {
                this.sourceEl.style.left = (this.startPos.winX + dx) + 'px';
                this.sourceEl.style.top = (this.startPos.winY + dy) + 'px';
            }

            if (e.clientY <= 70) {
                let allWins = document.querySelectorAll('.window.active');
                allWins.forEach(w => {
                    if (w !== this.sourceEl && !w.classList.contains('minimized')) {
                        w.classList.add('auto-minimizing-under');
                    }
                });
            } else {
                let underWins = document.querySelectorAll('.window.auto-minimizing-under');
                underWins.forEach(w => {
                    w.classList.remove('auto-minimizing-under');
                });
            }

            if (this.snapGhost) {
                if (e.clientY <= 14) {
                    this.currentSnapType = 'top';
                    this.snapGhost.className = 'snap-top active';
                } else if (e.clientX <= 14) {
                    this.currentSnapType = 'left';
                    this.snapGhost.className = 'snap-left active';
                } else if (e.clientX >= window.innerWidth - 14) {
                    this.currentSnapType = 'right';
                    this.snapGhost.className = 'snap-right active';
                } else {
                    this.currentSnapType = null;
                    this.snapGhost.className = '';
                }
            }
            return;
        }
        
        let dx = Math.abs(e.clientX - this.startPos.x), dy = Math.abs(e.clientY - this.startPos.y);
        if (dx > 3 || dy > 3) {
            if (!this.isDragMove) {
                this.dragging = true;
                this.isDragMove = true;
                if(this.sourceType === 'drawer') {
                    let drawerEl = document.getElementById('app-drawer');
                    if (drawerEl && drawerEl.classList.contains('open')) {
                        toggleAppDrawer();
                    }
                }
                if(this.sourceType === 'dock' && this.sourceEl) {
                    this.sourceEl.classList.add('dock-dragging-placeholder');
                }
            }
        }
        
        if (this.dragging && this.proxy) {
            this.proxy.style.position = 'fixed';
            this.proxy.style.pointerEvents = 'none';
            this.proxy.style.zIndex = '9999999';
            this.proxy.style.display = 'block';
            this.proxy.style.left = (e.clientX - 20) + 'px';
            this.proxy.style.top = (e.clientY - 20) + 'px';
            
            if (this.pImg) {
                this.pImg.style.width = '32px';
                this.pImg.style.height = '32px';
                this.pImg.style.objectFit = 'contain';
                this.pImg.style.opacity = '0.9';
            }
            
            if (this.sourceType === 'drawer' || this.sourceType === 'dock') {
                if (this.appId.startsWith('folder_')) {
                    this.pImg.src = 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png';
                } else {
                    let aData = APPS[this.appId] || HIDDEN_INTERNAL_APPS[this.appId];
                    if (aData && this.pImg) {
                        this.pImg.src = aData.icon;
                    }
                }
            } else if (this.sourceType === 'folder-app') {
                if (APPS[this.folderData.appKey] && this.pImg) this.pImg.src = APPS[this.folderData.appKey].icon;
            } else if (this.sourceType === 'desktop') {
                let it = desktopLayout[this.idx];
                if (it) {
                    if (it.type === 'app' && APPS[it.id] && this.pImg) {
                        this.pImg.src = APPS[it.id].icon;
                    } else if (it.type === 'folder' && this.pImg) {
                        this.pImg.src = 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png';
                    }
                }
            }

            let dkEl = document.getElementById('dock-container');
            if (dkEl) {
                let dkRect = dkEl.getBoundingClientRect();
                let isOverDock = (e.clientX >= dkRect.left - 20 && e.clientX <= dkRect.right + 20 && e.clientY >= dkRect.top - 20 && e.clientY <= dkRect.bottom + 20);
                
                let dockItems = Array.from(dkEl.querySelectorAll('.dock-item[data-id]'));
                dockItems.forEach(item => item.classList.remove('dock-gap-left', 'dock-gap-right'));

                if (isOverDock && dockItems.length > 0) {
                    let isHorizontal = sysConfig.barOrient === 'bottom' || sysConfig.barOrient === 'top';
                    let mousePos = isHorizontal ? e.clientX : e.clientY;
                    
                    let bestIdx = 0;
                    let closestDist = Infinity;
                    
                    dockItems.forEach((item, index) => {
                        let rect = item.getBoundingClientRect();
                        let center = isHorizontal ? (rect.left + rect.width / 2) : (rect.top + rect.height / 2);
                        let dist = Math.hypot(mousePos - center, 0);
                        if (dist < closestDist) {
                            closestDist = dist;
                            bestIdx = mousePos > center ? index + 1 : index;
                        }
                    });
                    
                    this.targetDockIdx = bestIdx;
                    if (bestIdx < dockItems.length) {
                        dockItems[bestIdx].classList.add('dock-gap-left');
                    } else if (dockItems.length > 0) {
                        dockItems[dockItems.length - 1].classList.add('dock-gap-right');
                    }
                } else {
                    this.targetDockIdx = null;
                }
            }
        }
    },
    
    end: function(e) {
        document.body.classList.remove('is-dragging-any');
        
        if (isDraggingDock) {
            isDraggingDock = false;
            let dw = document.getElementById('dock-wrapper');
            let dGhost = document.getElementById('dock-snap-ghost');
            if (dGhost) dGhost.className = '';
            
            if (dw) {
                dw.classList.remove('dragging-dock-live');
                dw.style.transform = '';
            }
            
            if (dockSnapTarget && !sysConfig.windowsTaskbarMode) {
                window.updateSysSetting('barOrient', dockSnapTarget);
            }
            dockSnapTarget = null;
            return;
        }

        if (this.snapGhost) {
            this.snapGhost.className = '';
        }

        if (this.sourceEl && this.sourceType === 'window') {
            this.sourceEl.classList.remove('dragging-win');
            
            let underWins = document.querySelectorAll('.window.auto-minimizing-under');
            if (underWins.length > 0) {
                underWins.forEach(w => {
                    w.classList.remove('auto-minimizing-under');
                    let targetWinId = w.id.replace('win-', '');
                    minimizeWindow(targetWinId);
                });
            }

            if (this.currentSnapType === 'top') {
                this.sourceEl.classList.remove('small-mode', 'snapped-left', 'snapped-right');
                this.sourceEl.style.width = '100vw';
                this.sourceEl.style.height = '100vh';
                this.sourceEl.style.left = '0px';
                this.sourceEl.style.top = '0px';
                startImmersiveMode(this.sourceEl);
            } else if (this.currentSnapType === 'left') {
                this.sourceEl.classList.remove('small-mode', 'snapped-right');
                this.sourceEl.classList.add('snapped-left');
                this.sourceEl.style.width = '50vw';
                this.sourceEl.style.height = '100vh';
                this.sourceEl.style.left = '0px';
                this.sourceEl.style.top = '0px';
                startImmersiveMode(this.sourceEl);
            } else if (this.currentSnapType === 'right') {
                this.sourceEl.classList.remove('small-mode', 'snapped-left');
                this.sourceEl.classList.add('snapped-right');
                this.sourceEl.style.width = '50vw';
                this.sourceEl.style.height = '100vh';
                this.sourceEl.style.left = '50vw';
                this.sourceEl.style.top = '0px';
                startImmersiveMode(this.sourceEl);
            }
            Hubertupdatesessionstorageee();
            this.sourceEl = null;
            return;
        }

        if(!this.sourceEl) return;
        if(!this.isDragMove && (this.sourceType === 'desktop' || this.sourceType === 'folder-app')) { this.reset(); return; }
        if(!this.dragging) { this.reset(); return; }
        
        let dkEl = document.getElementById('dock-container');
        let dkRect = dkEl ? dkEl.getBoundingClientRect() : null;
        let isOverDock = dkRect && (e.clientX >= dkRect.left - 20 && e.clientX <= dkRect.right + 20 && e.clientY >= dkRect.top - 20 && e.clientY <= dkRect.bottom + 20);

        if (this.sourceType === 'folder-app' && this.folderData) {
            Hubertclosefolderviewnn(null);
            let fIdx = this.folderData.folderIdx;
            let targetKey = this.folderData.appKey;
            let folderItem = desktopLayout[fIdx];
            if (folderItem && folderItem.type === 'folder') {
                folderItem.apps = folderItem.apps.filter(k => k !== targetKey);
                let nx = Math.round((e.clientX - 40) / 90) * 90;
                let ny = Math.round((e.clientY - 40) / 100) * 100;
                desktopLayout.push({type: 'app', id: targetKey, x: Math.max(20, nx), y: Math.max(20, ny)});
                
                if (folderItem.apps.length === 1) {
                    desktopLayout[fIdx] = {type: 'app', id: folderItem.apps[0], x: folderItem.x, y: folderItem.y};
                } else if (folderItem.apps.length === 0) {
                    desktopLayout.splice(fIdx, 1);
                }
                saveDesktop();
            }
            this.reset();
            return;
        }

        if (this.sourceType === 'dock') {
            if (!isOverDock) {
                let hitIdx = -1;
                let aAll = document.querySelectorAll('.desktop-app');
                for(let i=0; i<aAll.length; i++) {
                    let r = aAll[i].getBoundingClientRect();
                    let cX = r.left + r.width / 2;
                    let cY = r.top + r.height / 2;
                    let dist = Math.hypot(e.clientX - cX, e.clientY - cY);
                    if (dist < 55 || (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)) {
                        hitIdx = parseInt(aAll[i].dataset.idx);
                        break;
                    }
                }

                if (hitIdx > -1 && desktopLayout[hitIdx]) {
                    let targetDeskItem = desktopLayout[hitIdx];
                    if (targetDeskItem.type === 'app') {
                        targetDeskItem.type = 'folder';
                        targetDeskItem.apps = [targetDeskItem.id, this.appId];
                        delete targetDeskItem.id;
                    } else if (targetDeskItem.type === 'folder') {
                        if (!targetDeskItem.apps.includes(this.appId)) {
                            targetDeskItem.apps.push(this.appId);
                        }
                    }
                    saveDesktop();
                    this.reset();
                    return;
                }

                if (this.appId.startsWith('folder_')) {
                    dockOrder = dockOrder.filter(k => k !== this.appId);
                    syncPins();
                    renderUI();
                } else if (APPS[this.appId]) {
                    APPS[this.appId].pinned = false;
                    dockOrder = dockOrder.filter(k => k !== this.appId);
                    syncPins();
                    let nx = Math.round((e.clientX - 40) / 90) * 90;
                    let ny = Math.round((e.clientY - 40) / 100) * 100;
                    desktopLayout.push({type: 'app', id: this.appId, x: Math.max(20, nx), y: Math.max(20, ny)});
                    saveDesktop();
                    renderUI();
                }
                this.reset();
                return;
            } else if (this.targetDockIdx !== null) {
                dockOrder = dockOrder.filter(k => k !== this.appId);
                let insertAt = Math.min(this.targetDockIdx, dockOrder.length);
                dockOrder.splice(insertAt, 0, this.appId);
                syncPins();
                renderUI();
                this.reset();
                return;
            }
        }

        if (this.sourceType === 'desktop' && isOverDock) {
            let appItem = desktopLayout[this.idx];
            if (appItem && appItem.type === 'app') {
                let id = appItem.id;
                if (APPS[id] && id !== 'figure-cloud' && id !== 'figurex') {
                    if (!APPS[id].pinned) {
                        let pinCount = dockOrder.length;
                        if (pinCount >= 10) {
                            Hubertshownotiieee("Dock Limit Reached", "You have 10 apps pinned. Please unpin an app, and then you can pin the app you want.", "settings");
                            this.reset();
                            return;
                        }
                        APPS[id].pinned = true;
                    }
                    dockOrder = dockOrder.filter(k => k !== id);
                    let insertAt = this.targetDockIdx !== null ? Math.min(this.targetDockIdx, dockOrder.length) : dockOrder.length;
                    dockOrder.splice(insertAt, 0, id);
                    syncPins();
                    desktopLayout.splice(this.idx, 1);
                    saveDesktop();
                    renderUI();
                }
            } else if (appItem && appItem.type === 'folder') {
                let fId = appItem.folderId || ('folder_' + Date.now());
                appItem.folderId = fId;
                if (!dockOrder.includes(fId)) {
                    let insertAt = this.targetDockIdx !== null ? Math.min(this.targetDockIdx, dockOrder.length) : dockOrder.length;
                    dockOrder.splice(insertAt, 0, fId);
                    syncPins();
                    desktopLayout.splice(this.idx, 1);
                    saveDesktop();
                    renderUI();
                }
            }
            this.reset();
            return;
        }

        if (this.sourceType === 'drawer') {
            if (isOverDock) {
                if (APPS[this.appId] && this.appId !== 'figure-cloud' && this.appId !== 'figurex') {
                    if (!APPS[this.appId].pinned) {
                        if (dockOrder.length >= 10) {
                            Hubertshownotiieee("Dock Limit Reached", "You have 10 apps pinned. Please unpin an app, and then you can pin the app you want.", "settings");
                            this.reset();
                            return;
                        }
                        APPS[this.appId].pinned = true;
                    }
                    dockOrder = dockOrder.filter(k => k !== this.appId);
                    let insertAt = this.targetDockIdx !== null ? Math.min(this.targetDockIdx, dockOrder.length) : dockOrder.length;
                    dockOrder.splice(insertAt, 0, this.appId);
                    syncPins();
                    renderUI();
                }
            } else {
                let hitIdx = -1;
                let aAll = document.querySelectorAll('.desktop-app');
                for(let i=0; i<aAll.length; i++) {
                    let r = aAll[i].getBoundingClientRect();
                    let cX = r.left + r.width / 2;
                    let cY = r.top + r.height / 2;
                    let dist = Math.hypot(e.clientX - cX, e.clientY - cY);
                    if (dist < 55 || (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)) {
                        hitIdx = parseInt(aAll[i].dataset.idx);
                        break;
                    }
                }

                if (hitIdx > -1 && desktopLayout[hitIdx] && this.appId !== 'figure-cloud' && this.appId !== 'figurex') {
                    let targetDeskItem = desktopLayout[hitIdx];
                    if (targetDeskItem.type === 'app') {
                        targetDeskItem.type = 'folder';
                        targetDeskItem.apps = [targetDeskItem.id, this.appId];
                        delete targetDeskItem.id;
                    } else if (targetDeskItem.type === 'folder') {
                        if (!targetDeskItem.apps.includes(this.appId)) {
                            targetDeskItem.apps.push(this.appId);
                        }
                    }
                    saveDesktop();
                } else {
                    let nx = Math.round((e.clientX - 40) / 90) * 90, ny = Math.round((e.clientY - 40) / 100) * 100;
                    if (this.appId !== 'figure-cloud' && this.appId !== 'figurex') {
                        desktopLayout.push({type: 'app', id: this.appId, x: Math.max(20, nx), y: Math.max(20, ny)});
                        saveDesktop();
                    }
                }
            }
            this.reset();
            return;
        }

        if(this.sourceType === 'desktop') {
            let nx = Math.round((e.clientX - 40) / 90) * 90, ny = Math.round((e.clientY - 40) / 100) * 100;
            let tIdx = -1;
            let aAll = document.querySelectorAll('.desktop-app');
            for(let i=0; i<aAll.length; i++) {
                if(aAll[i] !== this.sourceEl) {
                    let r = aAll[i].getBoundingClientRect();
                    let cX = r.left + r.width / 2;
                    let cY = r.top + r.height / 2;
                    let dist = Math.hypot(e.clientX - cX, e.clientY - cY);
                    if (dist < 55 || (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)) {
                        tIdx = parseInt(aAll[i].dataset.idx);
                        break;
                    }
                }
            }
            
            if(tIdx > -1) {
                let targ = desktopLayout[tIdx];
                let drp = (desktopLayout[this.idx].type === 'app' ? [desktopLayout[this.idx].id] : desktopLayout[this.idx].apps);
                
                if(targ.type === 'app') {
                    targ.type = 'folder';
                    targ.apps = [targ.id].concat(drp);
                    delete targ.id;
                } else if(targ.type === 'folder') {
                    targ.apps = targ.apps.concat(drp);
                }
                
                desktopLayout.splice(this.idx, 1);
                saveDesktop();
            } else {
                desktopLayout[this.idx].x = Math.max(20, nx); 
                desktopLayout[this.idx].y = Math.max(20, ny); 
                saveDesktop();
            }
        }
        this.reset();
    },
    
    reset: function() {
        this.dragging = false;
        if(this.sourceEl) {
            this.sourceEl.style.opacity = '1';
            this.sourceEl.classList.remove('dock-dragging-placeholder');
        }
        this.sourceEl = null;
        this.targetDockIdx = null;
        this.folderData = null;
        if(this.proxy) this.proxy.style.display = 'none';
        if(this.badge) this.badge.style.display = 'none';
        
        let dkEl = document.getElementById('dock-container');
        if (dkEl) {
            let dockItems = dkEl.querySelectorAll('.dock-item[data-id]');
            dockItems.forEach(item => item.classList.remove('dock-gap-left', 'dock-gap-right', 'dock-dragging-placeholder'));
        }
    }
};
DragSystem.init();

var ResizeSystem = {
    resizing: false,
    winEl: null,
    startW: 0,
    startH: 0,
    startX: 0,
    startY: 0,
    
    init: function() {
        window.addEventListener('mousemove', e => this.move(e));
        window.addEventListener('mouseup', () => this.end());
    },
    
    start: function(e, win) {
        e.stopPropagation();
        e.preventDefault();
        this.resizing = true;
        this.winEl = win;
        this.startW = win.offsetWidth;
        this.startH = win.offsetHeight;
        this.startX = e.clientX;
        this.startY = e.clientY;
        document.body.classList.add('is-dragging-any');
    },
    
    move: function(e) {
        if (!this.resizing || !this.winEl) return;
        let dw = e.clientX - this.startX;
        let dh = e.clientY - this.startY;
        this.winEl.style.width = Math.max(400, this.startW + dw) + 'px';
        this.winEl.style.height = Math.max(300, this.startH + dh) + 'px';
    },
    
    end: function() {
        if (this.resizing) {
            this.resizing = false;
            this.winEl = null;
            document.body.classList.remove('is-dragging-any');
            Hubertupdatesessionstorageee();
        }
    }
};
ResizeSystem.init();

var systemUptime = 0;
setInterval(() => { if (isDesktopActive) systemUptime++; }, 1000);

var fLT = performance.now(); var fFr = 0; var fLC = 0;

function chkFps() {
    let nw = performance.now(); fFr++;
    if(nw - fLT >= 1000) {
        let cFps = fFr;
        let fv = document.getElementById('fps-val');
        if(fv) fv.innerText = cFps;

        if(cFps < 30 && systemUptime >= 3) {
            fLC++;
            if(fLC >= 2 && !sysConfig.optBg) {
                sysConfig.optBg = true;
                try {
                    localStorage.setItem('figure_sys_config', JSON.stringify(sysConfig));
                } catch(e) {}
                let bv = document.getElementById('bg-video');
                let lv = document.getElementById('lock-video');
                if(bv) bv.pause();
                if(lv) lv.pause();
                Hubertshownotiieee("Adaptive Optimization", "Low framerate detected (<30 FPS). Background video suspended.", "settings");
                Hubertbroadcastsettingsupdatee();
            }
        } else {
            fLC = 0;
        }
        
        fFr = 0; fLT = nw;
    }
    requestAnimationFrame(chkFps);
}
requestAnimationFrame(chkFps);

window.toggleControlCenter = function() {
    let cc = document.getElementById('control-center');
    if (cc) {
        cc.classList.toggle('active');
        document.getElementById('notification-history-tray').classList.remove('active');
    }
};

window.toggleNotificationHistory = function() {
    let nt = document.getElementById('notification-history-tray');
    if (nt) {
        nt.classList.toggle('active');
        document.getElementById('control-center').classList.remove('active');
    }
};

window.Hubertadjustsystemvolumeee = function(val) {
    let media = document.querySelectorAll('video, audio');
    media.forEach(m => {
        m.volume = val / 100;
    });
};

window.Hubertadjustsystembrightnessss = function(val) {
    document.body.style.filter = `brightness(${val}%)`;
};

var isRestoringSession = false;

function Hubertupdatesessionstorageee() {
    if (isRestoringSession) return;
    let aw = document.querySelectorAll('.window.active');
    let sessions = [];
    aw.forEach(w => {
        let id = w.id.replace('win-', '');
        if (id !== 'figure-cloud' && id !== 'dihcord' && id !== 'figurex') {
            sessions.push({
                id: id,
                smallMode: w.classList.contains('small-mode'),
                snappedLeft: w.classList.contains('snapped-left'),
                snappedRight: w.classList.contains('snapped-right'),
                width: w.style.width,
                height: w.style.height,
                left: w.style.left,
                top: w.style.top
            });
        }
    });
    try {
        localStorage.setItem('figure_open_windows_v2', JSON.stringify(sessions));
    } catch(e) {}
}

var sessionRestoreTimer = null;

function Hubertsessionprompteee() {
    try {
        let stored = localStorage.getItem('figure_open_windows_v2');
        if (stored) {
            let sessions = JSON.parse(stored);
            if (sessions && Array.isArray(sessions) && sessions.length > 0) {
                let banner = document.getElementById('restore-session-dialog');
                if (banner) {
                    banner.classList.add('show');
                    let count = 5;
                    let desc = banner.querySelector('.session-restore-desc');
                    if (desc) desc.innerText = `Reopen apps you were using? (${count}s)`;

                    sessionRestoreTimer = setInterval(() => {
                        count--;
                        if (desc) desc.innerText = `Reopen apps you were using? (${count}s)`;
                        if (count <= 0) {
                            clearInterval(sessionRestoreTimer);
                            banner.classList.remove('show');
                        }
                    }, 1000);
                }
            }
        }
    } catch(err) {}
}

window.Hubertslowsessiondecidenn = function(restore) {
    let banner = document.getElementById('restore-session-dialog');
    if (banner) {
        banner.classList.remove('show');
    }
    if (sessionRestoreTimer) {
        clearInterval(sessionRestoreTimer);
    }
    if (restore) {
        isRestoringSession = true;
        try {
            let stored = localStorage.getItem('figure_open_windows_v2');
            if (stored) {
                let sessions = JSON.parse(stored);
                sessions.forEach(s => {
                    openWindow(s.id);
                    let win = document.getElementById('win-' + s.id);
                    if (win) {
                        win.classList.remove('small-mode', 'snapped-left', 'snapped-right');
                        if (s.snappedLeft) {
                            win.classList.add('snapped-left');
                            win.style.width = '50vw';
                            win.style.height = '100vh';
                            win.style.left = '0px';
                            win.style.top = '0px';
                        } else if (s.snappedRight) {
                            win.classList.add('snapped-right');
                            win.style.width = '50vw';
                            win.style.height = '100vh';
                            win.style.left = '50vw';
                            win.style.top = '0px';
                        } else if (s.smallMode) {
                            win.classList.add('small-mode');
                            win.style.width = s.width || '800px';
                            win.style.height = s.height || '500px';
                            win.style.left = s.left || 'calc(50vw - 400px)';
                            win.style.top = s.top || 'calc(50vh - 250px)';
                        } else {
                            win.style.width = '100vw';
                            win.style.height = '100vh';
                            win.style.left = '0px';
                            win.style.top = '0px';
                        }
                    }
                });
            }
        } catch(err) {}
        isRestoringSession = false;
        Hubertupdatesessionstorageee();
        Hubertupdateactivdockk();
    } else {
        try {
            localStorage.removeItem('figure_open_windows_v2');
        } catch(e) {}
    }
};

window.addEventListener("gamepadconnected", function(e) {
    Hubertshowgamepadpromptmodal();
});

function Hubertshowgamepadpromptmodal() {
    let m = document.getElementById('figurex-gamepad-modal');
    if (m) {
        m.style.display = 'flex';
        setTimeout(() => m.classList.add('show-modal'), 20);
    }
}

window.Hubertclosefigurexmodalnn = function() {
    let m = document.getElementById('figurex-gamepad-modal');
    if (m) {
        m.classList.remove('show-modal');
        setTimeout(() => m.style.display = 'none', 300);
    }
};

window.Hubertlaunchfigurexappnn = function() {
    Hubertclosefigurexmodalnn();
    toggleApp('figurex');
};

function Hubertregisterbackgroundnotinn(appId, intervalMs, title, body) {
    setInterval(() => {
        if (!document.getElementById('win-' + appId) || document.getElementById('win-' + appId).classList.contains('minimized')) {
            Hubertshownotiieee(title, body, appId);
        }
    }, intervalMs);
}

setTimeout(() => {
    Hubertregisterbackgroundnotinn('cine', 60000, "Streaming Recommendation", "A new cinematic release is ready on Figure HUB.");
    Hubertregisterbackgroundnotinn('term', 90000, "Recommended Track", "Listen to our newly selected playlist on Spotify.");
}, 10000);

var cloudCanvasTimer = null;
var cloudCanvasActive = false;
var cloudScrollStage = 0;

window.Huberttriggercloudscenenn = function() {
    let drawer = document.getElementById('app-drawer');
    if (drawer) {
        drawer.classList.remove('open');
        drawer.style.display = 'none';
        drawer.style.transform = 'none';
    }
    let cloud = document.getElementById('figure-cloud-scene');
    if (cloud) {
        cloud.style.display = 'flex';
        setTimeout(() => {
            cloud.classList.add('active');
            cloud.style.opacity = '1';
            cloud.style.transform = 'none';
            initCloudParticles();
        }, 50);
    }
};

window.Hubertdismisscloudscenenn = function() {
    cloudScrollStage = 0;
    let drawer = document.getElementById('app-drawer');
    if (drawer) {
        drawer.style.transform = 'none';
        drawer.style.display = 'none';
        drawer.classList.remove('open');
    }
    let cloud = document.getElementById('figure-cloud-scene');
    if (cloud) {
        cloud.classList.remove('active');
        cloud.style.opacity = '0';
        cloud.style.display = 'none';
        stopCloudParticles();
    }
};

function initCloudParticles() {
    let canvas = document.getElementById('cloud-particles');
    if (!canvas) return;
    cloudCanvasActive = true;
    let ctx = canvas.getContext('2d');
    let w = canvas.width = window.innerWidth;
    let h = canvas.height = window.innerHeight;
    let particles = [];
    for (let i = 0; i < 40; i++) {
        particles.push({
            x: Math.random() * w,
            y: Math.random() * h,
            vx: (Math.random() - 0.5) * 0.2,
            vy: (Math.random() - 0.5) * 0.2 - 0.1,
            r: Math.random() * 2 + 0.5,
            alpha: Math.random() * 0.5 + 0.1
        });
    }
    function render() {
        if (!cloudCanvasActive) return;
        ctx.clearRect(0, 0, w, h);
        particles.forEach(p => {
            ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
            p.x += p.vx;
            p.y += p.vy;
            if (p.x < 0) p.x = w;
            if (p.x > w) p.x = 0;
            if (p.y < 0) p.y = h;
            if (p.y > h) p.y = 0;
        });
        cloudCanvasTimer = requestAnimationFrame(render);
    }
    render();
}

function stopCloudParticles() {
    cloudCanvasActive = false;
    if (cloudCanvasTimer) {
        cancelAnimationFrame(cloudCanvasTimer);
    }
}

window.Hubertlaunchcloudappnn = function() {
    Hubertdismisscloudscenenn();
    toggleApp('figure-cloud');
};

window.Hubertpopulatewallpapermenun = function(filterMode) {
    let unlockedGrid = document.getElementById('wp-grid-unlocked');
    let lockedGrid = document.getElementById('wp-grid-locked');
    if (!unlockedGrid || !lockedGrid) return;
    
    unlockedGrid.innerHTML = '';
    lockedGrid.innerHTML = '';
    
    for (let k in wallpaperRegistry) {
        let wall = wallpaperRegistry[k];
        let isLocked = wall.locked && !unlockedWallpapers.includes(wall.id);
        let card = document.createElement('div');
        card.className = 'wp-text-card';
        if (isLocked) card.classList.add('wp-locked');
        let isVideo = wall.url.match(/\.(mp4|webm)$/i);
        
        card.innerHTML = `
            <span class="wp-text-card-name">${wall.name}</span>
            <span class="wp-text-card-tag">${isVideo ? 'LIVE VIDEO' : 'STATIC IMG'}</span>
        `;
        
        if (!isLocked) {
            card.onclick = function() {
                Hubertopenwptargetmodalnn(k);
            };
        }
        
        if (isLocked) {
            lockedGrid.appendChild(card);
        } else {
            unlockedGrid.appendChild(card);
        }
    }
};

window.Hubertunpinallappsnn = function() {
    for (let key in APPS) {
        APPS[key].pinned = false;
    }
    dockOrder = [];
    syncPins();
    renderUI();
    Hubertbroadcastsettingsupdatee();
};

var interactiveBgType = 'none';
var interactiveCanvasTimer = null;
var mousePos = { x: -1000, y: -1000 };
var bgEntities = [];

function setInteractiveBgMode(mode) {
    interactiveBgType = mode || 'none';
    let canvas = document.getElementById('interactive-bg-canvas');
    if (!canvas) return;
    if (interactiveBgType === 'none') {
        canvas.style.display = 'none';
        if (interactiveCanvasTimer) cancelAnimationFrame(interactiveCanvasTimer);
        let ctx = canvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    } else {
        canvas.style.display = 'block';
        initInteractiveCanvas();
    }
}

function initInteractiveBackground() {
    window.addEventListener('mousemove', function(e) {
        mousePos.x = e.clientX;
        mousePos.y = e.clientY;
    });
    window.addEventListener('resize', function() {
        let canvas = document.getElementById('interactive-bg-canvas');
        if (canvas) {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            resetBgEntities();
        }
    });
}

function resetBgEntities() {
    bgEntities = [];
    let w = window.innerWidth;
    let h = window.innerHeight;
    
    if (interactiveBgType === 'lines' || interactiveBgType === 'grid') {
        for (let i = 0; i < 35; i++) {
            bgEntities.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.6 });
        }
    } else if (interactiveBgType === 'swirl') {
        for (let i = 0; i < 45; i++) {
            bgEntities.push({ angle: Math.random() * Math.PI * 2, radius: Math.random() * 160 + 30, speed: Math.random() * 0.02 + 0.008, size: Math.random() * 2 + 1 });
        }
    } else if (interactiveBgType === 'repulse') {
        for (let i = 0; i < 40; i++) {
            bgEntities.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4 });
        }
    } else if (interactiveBgType === 'rain') {
        for (let i = 0; i < 35; i++) {
            bgEntities.push({ x: Math.random() * w, y: Math.random() * h, speed: Math.random() * 3 + 2, len: Math.random() * 16 + 8 });
        }
    } else if (interactiveBgType === 'stars') {
        for (let i = 0; i < 60; i++) {
            bgEntities.push({ x: (Math.random() - 0.5) * w, y: (Math.random() - 0.5) * h, z: Math.random() * w });
        }
    } else if (interactiveBgType === 'waves') {
        for (let i = 0; i < 4; i++) {
            bgEntities.push({ phase: i * 0.8, speed: 0.015, amp: 35 + i * 15 });
        }
    } else if (interactiveBgType === 'orbs') {
        for (let i = 0; i < 8; i++) {
            bgEntities.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, r: Math.random() * 35 + 20 });
        }
    }
}

function initInteractiveCanvas() {
    let canvas = document.getElementById('interactive-bg-canvas');
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    resetBgEntities();
    
    if (interactiveCanvasTimer) cancelAnimationFrame(interactiveCanvasTimer);

    function step() {
        if (interactiveBgType === 'none') return;
        let hasActiveWin = document.querySelector('.window.active');
        if (hasActiveWin) {
            interactiveCanvasTimer = requestAnimationFrame(step);
            return;
        }

        let ctx = canvas.getContext('2d');
        let w = canvas.width;
        let h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        if (interactiveBgType === 'lines') {
            for (let i = 0; i < bgEntities.length; i++) {
                let p = bgEntities[i];
                p.x += p.vx; p.y += p.vy;
                if (p.x < 0) p.x = w; if (p.x > w) p.x = 0;
                if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;

                let dMouse = Math.hypot(mousePos.x - p.x, mousePos.y - p.y);
                if (dMouse < 150) {
                    ctx.strokeStyle = `rgba(255, 255, 255, ${0.35 * (1 - dMouse / 150)})`;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(mousePos.x, mousePos.y);
                    ctx.stroke();
                }

                ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
                ctx.beginPath();
                ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (interactiveBgType === 'swirl') {
            for (let i = 0; i < bgEntities.length; i++) {
                let p = bgEntities[i];
                p.angle += p.speed;
                let targetX = mousePos.x > 0 ? mousePos.x : w / 2;
                let targetY = mousePos.y > 0 ? mousePos.y : h / 2;
                let px = targetX + Math.cos(p.angle) * p.radius;
                let py = targetY + Math.sin(p.angle) * p.radius;

                ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
                ctx.beginPath();
                ctx.arc(px, py, p.size, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (interactiveBgType === 'repulse') {
            for (let i = 0; i < bgEntities.length; i++) {
                let p = bgEntities[i];
                p.x += p.vx; p.y += p.vy;
                if (p.x < 0) p.x = w; if (p.x > w) p.x = 0;
                if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;

                let d = Math.hypot(mousePos.x - p.x, mousePos.y - p.y);
                let drawX = p.x;
                let drawY = p.y;
                if (d < 100) {
                    let angle = Math.atan2(p.y - mousePos.y, p.x - mousePos.x);
                    let push = (100 - d) * 0.6;
                    drawX += Math.cos(angle) * push;
                    drawY += Math.sin(angle) * push;
                }

                ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
                ctx.beginPath();
                ctx.arc(drawX, drawY, 2, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (interactiveBgType === 'rain') {
            for (let i = 0; i < bgEntities.length; i++) {
                let p = bgEntities[i];
                p.y += p.speed;
                if (p.y > h) { p.y = -p.len; p.x = Math.random() * w; }
                let d = Math.abs(mousePos.x - p.x);
                let alpha = d < 80 ? 0.7 : 0.2;

                ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p.x, p.y + p.len);
                ctx.stroke();
            }
        } else if (interactiveBgType === 'stars') {
            for (let i = 0; i < bgEntities.length; i++) {
                let p = bgEntities[i];
                p.z -= 2;
                if (p.z <= 0) { p.z = w; p.x = (Math.random() - 0.5) * w; p.y = (Math.random() - 0.5) * h; }
                let k = 130 / p.z;
                let px = p.x * k + w / 2;
                let py = p.y * k + h / 2;
                if (px >= 0 && px <= w && py >= 0 && py <= h) {
                    ctx.fillStyle = `rgba(255, 255, 255, ${1 - p.z / w})`;
                    ctx.beginPath();
                    ctx.arc(px, py, Math.max(1, (1 - p.z / w) * 2), 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        } else if (interactiveBgType === 'grid') {
            for (let i = 0; i < bgEntities.length; i++) {
                let p = bgEntities[i];
                p.x += p.vx; p.y += p.vy;
                if (p.x < 0) p.x = w; if (p.x > w) p.x = 0;
                if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;

                for (let j = i + 1; j < bgEntities.length; j++) {
                    let p2 = bgEntities[j];
                    let d = Math.hypot(p.x - p2.x, p.y - p2.y);
                    if (d < 80) {
                        ctx.strokeStyle = `rgba(255, 255, 255, ${0.15 * (1 - d / 80)})`;
                        ctx.beginPath();
                        ctx.moveTo(p.x, p.y);
                        ctx.lineTo(p2.x, p2.y);
                        ctx.stroke();
                    }
                }
            }
        } else if (interactiveBgType === 'waves') {
            let mY = mousePos.y > 0 ? (mousePos.y / h) * 30 : 15;
            for (let i = 0; i < bgEntities.length; i++) {
                let wObj = bgEntities[i];
                wObj.phase += wObj.speed;
                ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
                ctx.beginPath();
                for (let x = 0; x < w; x += 16) {
                    let y = h / 2 + Math.sin(x * 0.006 + wObj.phase) * (wObj.amp + mY);
                    if (x === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
        } else if (interactiveBgType === 'orbs') {
            for (let i = 0; i < bgEntities.length; i++) {
                let o = bgEntities[i];
                o.x += o.vx; o.y += o.vy;
                if (o.x < -40) o.x = w + 40; if (o.x > w + 40) o.x = -40;
                if (o.y < -40) o.y = h + 40; if (o.y > h + 40) o.y = -40;

                let d = Math.hypot(mousePos.x - o.x, mousePos.y - o.y);
                if (d < 160) {
                    o.x += (mousePos.x - o.x) * 0.01;
                    o.y += (mousePos.y - o.y) * 0.01;
                }

                let grad = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r);
                grad.addColorStop(0, "rgba(255, 255, 255, 0.08)");
                grad.addColorStop(1, "rgba(255, 255, 255, 0)");
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        interactiveCanvasTimer = requestAnimationFrame(step);
    }
    step();
}

window.FOSLock = (function() {
    const STORAGE_KEY = 'figure_os_step1_v8';
    const THEMES = [
        { id: 'obsidian', name: 'Obsidian', primary: '#ffffff', secondary: '#82828c', rgb: [255, 255, 255] },
        { id: 'gold', name: 'Espresso Gold', primary: '#f7efe4', secondary: '#dfb065', rgb: [223, 176, 101] },
        { id: 'moss', name: 'Forest Moss', primary: '#eaf4ec', secondary: '#7cb98f', rgb: [124, 185, 143] },
        { id: 'crimson', name: 'Crimson Velvet', primary: '#faecee', secondary: '#d4626b', rgb: [212, 98, 107] },
        { id: 'sandstone', name: 'Sandstone', primary: '#f7f0e9', secondary: '#d68562', rgb: [214, 133, 98] }
    ];
    const LOCK_MODES = [
        { id: 'sddm', name: 'SDDM Focus', wire: '<div style="margin-top:auto;"><div class="wire-bar" style="width:26px;height:6px;margin-bottom:3px;"></div><div class="wire-bar" style="width:38px;height:3px;opacity:0.45;"></div></div>' },
        { id: 'stacked', name: 'Stacked', wire: '<div style="margin:auto;display:flex;flex-direction:column;align-items:center;gap:3px;"><div class="wire-bar" style="width:16px;height:6px;"></div><div class="wire-bar" style="width:16px;height:6px;opacity:0.5;"></div><div class="wire-box" style="width:34px;height:10px;margin-top:2px;"></div></div>' },
        { id: 'bento', name: 'Bento', wire: '<div style="margin:auto;display:grid;grid-template-columns:1fr 1fr;gap:4px;width:100%;height:100%;"><div class="wire-box"></div><div class="wire-box"></div></div>' },
        { id: 'minimal', name: 'Minimal', wire: '<div style="margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;width:100%;"><div class="wire-bar" style="width:22px;height:6px;"></div><div class="wire-box" style="width:36px;height:9px;border-radius:99px;"></div></div>' },
        { id: 'classic', name: 'Classic', wire: '<div style="margin:auto;display:flex;flex-direction:column;align-items:center;gap:3px;"><div class="wire-bar" style="width:24px;height:5px;"></div><div class="wire-box" style="width:12px;height:12px;border-radius:50%;"></div><div class="wire-bar" style="width:28px;height:4px;opacity:0.5;"></div></div>' }
    ];
    const REGIONS = [
        { tz: 'America/New_York', city: 'New York', cont: 'Americas', cc: 'US' },
        { tz: 'America/Los_Angeles', city: 'Los Angeles', cont: 'Americas', cc: 'US' },
        { tz: 'America/Chicago', city: 'Chicago', cont: 'Americas', cc: 'US' },
        { tz: 'America/Denver', city: 'Denver', cont: 'Americas', cc: 'US' },
        { tz: 'America/Phoenix', city: 'Phoenix', cont: 'Americas', cc: 'US' },
        { tz: 'America/Toronto', city: 'Toronto', cont: 'Americas', cc: 'CA' },
        { tz: 'America/Vancouver', city: 'Vancouver', cont: 'Americas', cc: 'CA' },
        { tz: 'America/Mexico_City', city: 'Mexico City', cont: 'Americas', cc: 'MX' },
        { tz: 'America/Sao_Paulo', city: 'Sao Paulo', cont: 'Americas', cc: 'BR' },
        { tz: 'America/Argentina/Buenos_Aires', city: 'Buenos Aires', cont: 'Americas', cc: 'AR' },
        { tz: 'America/Bogota', city: 'Bogota', cont: 'Americas', cc: 'CO' },
        { tz: 'America/Santiago', city: 'Santiago', cont: 'Americas', cc: 'CL' },
        { tz: 'Europe/London', city: 'London', cont: 'Europe', cc: 'GB' },
        { tz: 'Europe/Paris', city: 'Paris', cont: 'Europe', cc: 'FR' },
        { tz: 'Europe/Berlin', city: 'Berlin', cont: 'Europe', cc: 'DE' },
        { tz: 'Europe/Madrid', city: 'Madrid', cont: 'Europe', cc: 'ES' },
        { tz: 'Europe/Rome', city: 'Rome', cont: 'Europe', cc: 'IT' },
        { tz: 'Europe/Amsterdam', city: 'Amsterdam', cont: 'Europe', cc: 'NL' },
        { tz: 'Europe/Zurich', city: 'Zurich', cont: 'Europe', cc: 'CH' },
        { tz: 'Europe/Stockholm', city: 'Stockholm', cont: 'Europe', cc: 'SE' },
        { tz: 'Europe/Warsaw', city: 'Warsaw', cont: 'Europe', cc: 'PL' },
        { tz: 'Europe/Istanbul', city: 'Istanbul', cont: 'Europe', cc: 'TR' },
        { tz: 'Europe/Moscow', city: 'Moscow', cont: 'Europe', cc: 'RU' },
        { tz: 'Asia/Dubai', city: 'Dubai', cont: 'Asia', cc: 'AE' },
        { tz: 'Asia/Riyadh', city: 'Riyadh', cont: 'Asia', cc: 'SA' },
        { tz: 'Asia/Kolkata', city: 'Mumbai', cont: 'Asia', cc: 'IN' },
        { tz: 'Asia/Bangkok', city: 'Bangkok', cont: 'Asia', cc: 'TH' },
        { tz: 'Asia/Singapore', city: 'Singapore', cont: 'Asia', cc: 'SG' },
        { tz: 'Asia/Jakarta', city: 'Jakarta', cont: 'Asia', cc: 'ID' },
        { tz: 'Asia/Manila', city: 'Manila', cont: 'Asia', cc: 'PH' },
        { tz: 'Asia/Shanghai', city: 'Shanghai', cont: 'Asia', cc: 'CN' },
        { tz: 'Asia/Tokyo', city: 'Tokyo', cont: 'Asia', cc: 'JP' },
        { tz: 'Asia/Seoul', city: 'Seoul', cont: 'Asia', cc: 'KR' },
        { tz: 'Africa/Cairo', city: 'Cairo', cont: 'Africa', cc: 'EG' },
        { tz: 'Africa/Johannesburg', city: 'Johannesburg', cont: 'Africa', cc: 'ZA' },
        { tz: 'Africa/Lagos', city: 'Lagos', cont: 'Africa', cc: 'NG' },
        { tz: 'Africa/Nairobi', city: 'Nairobi', cont: 'Africa', cc: 'KE' },
        { tz: 'Africa/Casablanca', city: 'Casablanca', cont: 'Africa', cc: 'MA' },
        { tz: 'Australia/Sydney', city: 'Sydney', cont: 'Oceania', cc: 'AU' },
        { tz: 'Australia/Melbourne', city: 'Melbourne', cont: 'Oceania', cc: 'AU' },
        { tz: 'Pacific/Auckland', city: 'Auckland', cont: 'Oceania', cc: 'NZ' },
        { tz: 'UTC', city: 'UTC', cont: 'All', cc: 'UTC' }
    ];
    const FLAGS = {
        US: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#b22234"/><rect y="2.2" width="24" height="2" fill="#fff"/><rect y="6.2" width="24" height="2" fill="#fff"/><rect y="10.2" width="24" height="2" fill="#fff"/><rect y="14" width="24" height="2" fill="#fff"/><rect width="11" height="8.2" fill="#3c3b6e"/></svg>',
        CA: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#fff"/><rect width="6" height="16" fill="#d80621"/><rect x="18" width="6" height="16" fill="#d80621"/><path d="M12 3.8l1 2.5 2-.5-.8 1.9 1.6.9-2.2.8.3 1.4-2-.3v2h-.8v-2l-2 .3.3-1.4-2.2-.8 1.6-.9-.8-1.9 2 .5z" fill="#d80621"/></svg>',
        MX: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="8" height="16" fill="#006847"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" fill="#ce1126"/><circle cx="12" cy="8" r="1.9" fill="#8b6f3d"/></svg>',
        BR: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#009c3b"/><polygon points="12,2 21,8 12,14 3,8" fill="#ffdf00"/><circle cx="12" cy="8" r="3" fill="#002776"/></svg>',
        AR: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#74acdf"/><rect y="5.3" width="24" height="5.4" fill="#fff"/><circle cx="12" cy="8" r="1.8" fill="#f6b40e"/></svg>',
        CO: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="8" fill="#fcd116"/><rect y="8" width="24" height="4" fill="#003893"/><rect y="12" width="24" height="4" fill="#ce1126"/></svg>',
        CL: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="8" fill="#fff"/><rect y="8" width="24" height="8" fill="#d52b1e"/><rect width="8" height="8" fill="#0039a6"/><circle cx="4" cy="4" r="1.4" fill="#fff"/></svg>',
        GB: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#012169"/><path d="M0 0l24 16M24 0L0 16" stroke="#fff" stroke-width="2.6"/><path d="M0 0l24 16M24 0L0 16" stroke="#c8102e" stroke-width="1.2"/><path d="M12 0v16M0 8h24" stroke="#fff" stroke-width="4.2"/><path d="M12 0v16M0 8h24" stroke="#c8102e" stroke-width="2.4"/></svg>',
        FR: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="8" height="16" fill="#002395"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" fill="#ed2939"/></svg>',
        DE: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="5.3" fill="#111"/><rect y="5.3" width="24" height="5.4" fill="#dd0000"/><rect y="10.7" width="24" height="5.3" fill="#ffce00"/></svg>',
        ES: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#aa151b"/><rect y="4" width="24" height="8" fill="#f1bf00"/></svg>',
        IT: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="8" height="16" fill="#009246"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" fill="#ce2b37"/></svg>',
        NL: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="5.3" fill="#ae1c28"/><rect y="5.3" width="24" height="5.4" fill="#fff"/><rect y="10.7" width="24" height="5.3" fill="#21468b"/></svg>',
        CH: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#d52b1e"/><rect x="10.5" y="3.5" width="3" height="9" fill="#fff"/><rect x="7.5" y="6.5" width="9" height="3" fill="#fff"/></svg>',
        SE: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#006aa7"/><rect x="7" width="3" height="16" fill="#fecc00"/><rect y="6.5" width="24" height="3" fill="#fecc00"/></svg>',
        PL: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="8" fill="#fff"/><rect y="8" width="24" height="8" fill="#dc143c"/></svg>',
        TR: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#e30a17"/><circle cx="10" cy="8" r="4" fill="#fff"/><circle cx="11.2" cy="8" r="3.2" fill="#e30a17"/><polygon points="14.5,8 16.5,8.6 15.3,7 15.3,9 16.5,7.4" fill="#fff"/></svg>',
        RU: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="5.3" fill="#fff"/><rect y="5.3" width="24" height="5.4" fill="#0039a6"/><rect y="10.7" width="24" height="5.3" fill="#d52b1e"/></svg>',
        AE: '<svg width="24" height="16" viewBox="0 0 24 16"><rect x="6" width="18" height="5.3" fill="#00732f"/><rect x="6" y="5.3" width="18" height="5.4" fill="#fff"/><rect x="6" y="10.7" width="18" height="5.3" fill="#111"/><rect width="6" height="16" fill="#ff0000"/></svg>',
        SA: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#006c35"/><rect x="6" y="6.5" width="12" height="1.5" rx="0.7" fill="#fff"/><rect x="8" y="10" width="8" height="1.2" rx="0.6" fill="#fff"/></svg>',
        IN: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="5.3" fill="#ff9933"/><rect y="5.3" width="24" height="5.4" fill="#fff"/><rect y="10.7" width="24" height="5.3" fill="#138808"/><circle cx="12" cy="8" r="1.8" fill="none" stroke="#000080" stroke-width="0.9"/></svg>',
        TH: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#a51931"/><rect y="2.8" width="24" height="10.4" fill="#fff"/><rect y="5.3" width="24" height="5.4" fill="#2d2a4a"/></svg>',
        SG: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="8" fill="#ef3340"/><rect y="8" width="24" height="8" fill="#fff"/><circle cx="6.2" cy="4" r="2.2" fill="#fff"/><circle cx="7" cy="4" r="2" fill="#ef3340"/></svg>',
        ID: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="8" fill="#ce1126"/><rect y="8" width="24" height="8" fill="#fff"/></svg>',
        PH: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="8" fill="#0038a8"/><rect y="8" width="24" height="8" fill="#ce1126"/><polygon points="0,0 10,8 0,16" fill="#fff"/><circle cx="3.5" cy="8" r="1.5" fill="#fcd116"/></svg>',
        CN: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#de2910"/><polygon points="5,3 5.7,5 7.7,5 6.1,6.1 6.7,8 5,6.8 3.3,8 3.9,6.1 2.3,5 4.3,5" fill="#ffde00"/></svg>',
        JP: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#fff"/><circle cx="12" cy="8" r="4.2" fill="#bc002d"/></svg>',
        KR: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#fff"/><path d="M12 4.5a3.5 3.5 0 0 1 0 7z" fill="#cd2e3a"/><path d="M12 4.5a3.5 3.5 0 0 0 0 7z" fill="#0047a0"/></svg>',
        EG: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="5.3" fill="#ce1126"/><rect y="5.3" width="24" height="5.4" fill="#fff"/><rect y="10.7" width="24" height="5.3" fill="#111"/><circle cx="12" cy="8" r="1.5" fill="#c09300"/></svg>',
        ZA: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="8" fill="#e03c31"/><rect y="8" width="24" height="8" fill="#001489"/><path d="M0 0l10 8-10 8V0z" fill="#111"/><path d="M0 2l8 6-8 6M8 8h16" stroke="#007749" stroke-width="3.2" fill="none"/></svg>',
        NG: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="8" height="16" fill="#008751"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" fill="#008751"/></svg>',
        KE: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="5" fill="#111"/><rect y="5.5" width="24" height="5" fill="#bb0000"/><rect y="11" width="24" height="5" fill="#006600"/><ellipse cx="12" cy="8" rx="1.8" ry="3.2" fill="#fff"/></svg>',
        MA: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#c1272d"/><polygon points="12,4.2 13,7 15.8,7 13.5,8.7 14.3,11.5 12,9.8 9.7,11.5 10.5,8.7 8.2,7 11,7" fill="none" stroke="#006233" stroke-width="0.9"/></svg>',
        AU: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#00008b"/><rect width="11" height="8" fill="#012169"/><path d="M5.5 0v8M0 4h11" stroke="#fff" stroke-width="1.8"/><path d="M5.5 0v8M0 4h11" stroke="#c8102e" stroke-width="1"/><circle cx="17.5" cy="5" r="1" fill="#fff"/><circle cx="19" cy="10" r="1" fill="#fff"/><circle cx="15" cy="11" r="0.9" fill="#fff"/></svg>',
        NZ: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#00247d"/><rect width="11" height="8" fill="#012169"/><path d="M5.5 0v8M0 4h11" stroke="#fff" stroke-width="1.8"/><path d="M5.5 0v8M0 4h11" stroke="#cc142b" stroke-width="1"/><circle cx="17.5" cy="4" r="1" fill="#cc142b"/><circle cx="19.5" cy="8" r="1" fill="#cc142b"/><circle cx="17" cy="12" r="1" fill="#cc142b"/></svg>',
        UTC: '<svg width="24" height="16" viewBox="0 0 24 16"><rect width="24" height="16" fill="#18181c"/><circle cx="12" cy="8" r="4.8" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="1.1"/><path d="M7.2 8h9.6M12 3.2v9.6" stroke="rgba(255,255,255,0.5)" stroke-width="0.9"/></svg>'
    };

    let initialTz = 'America/New_York';
    try { initialTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York'; } catch (e) {}
    if (!REGIONS.find(r => r.tz === initialTz)) {
        const parts = initialTz.split('/');
        REGIONS.unshift({ tz: initialTz, city: (parts[parts.length - 1] || initialTz).replace(/_/g, ' '), cont: 'All', cc: 'UTC' });
    }

    let state = {
        setupCompleted: true,
        username: 'User',
        pfpDataUrl: '',
        timezone: initialTz,
        use24h: false,
        securityEnabled: false,
        securityType: 'password',
        secret: '',
        lockMode: 'sddm',
        theme: 'obsidian',
        backdrop: 'wallpaper',
        dnd: false
    };

    let isSwitchingMode = false;
    let lastCalKey = '';
    let ambientAnimStarted = false;

    function buildCookieBurstPath(cx, cy, outerR, innerR, lobes) {
        const step = (Math.PI * 2) / lobes;
        let d = '';
        for (let i = 0; i < lobes; i++) {
            const a0 = i * step - Math.PI / 2, aMid = a0 + step * 0.5, a1 = a0 + step;
            const x0 = cx + Math.cos(a0) * outerR, y0 = cy + Math.sin(a0) * outerR;
            const xm = cx + Math.cos(aMid) * innerR, ym = cy + Math.sin(aMid) * innerR;
            const x1 = cx + Math.cos(a1) * outerR, y1 = cy + Math.sin(a1) * outerR;
            const c1x = cx + Math.cos(a0 + step * 0.24) * (outerR * 1.03), c1y = cy + Math.sin(a0 + step * 0.24) * (outerR * 1.03);
            const c2x = cx + Math.cos(aMid - step * 0.16) * (innerR * 0.99), c2y = cy + Math.sin(aMid - step * 0.16) * (innerR * 0.99);
            const c3x = cx + Math.cos(aMid + step * 0.16) * (innerR * 0.99), c3y = cy + Math.sin(aMid + step * 0.16) * (innerR * 0.99);
            const c4x = cx + Math.cos(a1 - step * 0.24) * (outerR * 1.03), c4y = cy + Math.sin(a1 - step * 0.24) * (outerR * 1.03);
            if (i === 0) d += 'M ' + x0.toFixed(2) + ' ' + y0.toFixed(2) + ' ';
            d += 'C ' + c1x.toFixed(2) + ' ' + c1y.toFixed(2) + ', ' + c2x.toFixed(2) + ' ' + c2y.toFixed(2) + ', ' + xm.toFixed(2) + ' ' + ym.toFixed(2) + ' ';
            d += 'C ' + c3x.toFixed(2) + ' ' + c3y.toFixed(2) + ', ' + c4x.toFixed(2) + ' ' + c4y.toFixed(2) + ', ' + x1.toFixed(2) + ' ' + y1.toFixed(2) + ' ';
        }
        return d + 'Z';
    }

    function getLogoSvg(size) {
        const burstA = buildCookieBurstPath(9.0, 9.0, 6.2, 4.7, 10);
        const burstB = buildCookieBurstPath(23.0, 23.0, 6.2, 4.7, 10);
        return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 32 32" fill="none">' +
            '<path d="' + burstA + '" fill="currentColor" fill-opacity="0.58"/>' +
            '<path d="' + burstB + '" fill="currentColor" fill-opacity="0.58"/>' +
            '<rect x="15.5" y="3.4" width="13.1" height="13.1" rx="2.9" fill="currentColor"/>' +
            '<rect x="3.4" y="15.5" width="13.1" height="13.1" rx="2.9" fill="currentColor"/>' +
        '</svg>';
    }

    function renderLockLogos() {
        const slots = { 'boot-logo-inner': 34, 'poweroff-logo-slot': 58 };
        Object.keys(slots).forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = getLogoSvg(slots[id]);
        });
    }

    function syncFromStorage() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    state = Object.assign(state, parsed);
                    if (state.backdrop === 'velvet' || !state.backdrop) state.backdrop = 'wallpaper';
                }
            }
            const uName = localStorage.getItem('figure_user_name');
            if (uName) state.username = uName;
            if (typeof sysConfig.use24h === 'boolean') state.use24h = sysConfig.use24h;
            const modeMap = { sddm: 'sddm', centered: 'sddm', stacked: 'stacked', bento: 'bento', 'left-column': 'bento', minimal: 'minimal', minimalist: 'minimal', classic: 'classic', clean: 'classic' };
            if (sysConfig.lockLayout && modeMap[sysConfig.lockLayout]) state.lockMode = modeMap[sysConfig.lockLayout];
            const themeMap = { obsidian: 'obsidian', monochrome: 'obsidian', gold: 'gold', solar: 'gold', moss: 'moss', matrix: 'moss', crimson: 'crimson', sandstone: 'sandstone' };
            if (sysConfig.themeId && themeMap[sysConfig.themeId]) state.theme = themeMap[sysConfig.themeId];
        } catch (e) {}

        const lockScr = document.getElementById('lock-screen');
        if (lockScr) {
            lockScr.setAttribute('data-mode', state.lockMode || 'sddm');
            lockScr.setAttribute('data-theme', state.theme || 'obsidian');
        }
        const dndBtn = document.getElementById('btn-dnd');
        if (dndBtn) dndBtn.classList.toggle('active-state', !!state.dnd);

        renderPfpEverywhere();
        buildModeCards();
        buildThemeDots();
        applyBackdropSelection(state.backdrop || 'wallpaper', true);
        updateAllClocks();
        syncNotifications(false);
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) {}
    }

    function getThemeRgb() {
        return (THEMES.find(x => x.id === state.theme) || THEMES[0]).rgb;
    }

    function applyTheme(themeId) {
        state.theme = themeId;
        saveState();
        const lockScr = document.getElementById('lock-screen');
        if (lockScr) lockScr.setAttribute('data-theme', themeId);
        if (window.updateSysSetting) window.updateSysSetting('themeId', themeId);
        buildThemeDots();
        buildModeCards();
    }

    function getRegionObj(tz) {
        return REGIONS.find(r => r.tz === tz) || REGIONS[0];
    }

    function getTimeParts(date, timeZone, use24h) {
        const tz = timeZone || initialTz;
        try {
            const tParts = {}, dParts = {}, sParts = {}, h24Parts = {};
            new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: use24h ? 'h23' : 'h12' }).formatToParts(date).forEach(p => { tParts[p.type] = p.value; });
            new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).formatToParts(date).forEach(p => { h24Parts[p.type] = p.value; });
            new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: '2-digit', year: 'numeric' }).formatToParts(date).forEach(p => { dParts[p.type] = p.value; });
            new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: '2-digit' }).formatToParts(date).forEach(p => { sParts[p.type] = p.value; });
            const hh = (tParts.hour || '00').padStart(2, '0'), mm = (tParts.minute || '00').padStart(2, '0');
            const ampm = use24h ? '' : (tParts.dayPeriod || '').toUpperCase();
            const hour24Num = parseInt(h24Parts.hour || '12', 10);
            const weekdayStr = dParts.weekday || 'Friday';
            return {
                hh, mm, inline: (use24h ? hh : String(parseInt(hh, 10))) + ':' + mm, ampm,
                hour24Num: isNaN(hour24Num) ? 12 : hour24Num,
                monthFull: dParts.month || 'December', dayNum: dParts.day || '01', yearNum: parseInt(dParts.year || '2026', 10),
                weekdayUpper: weekdayStr.toUpperCase(),
                dateFull: weekdayStr + ', ' + (dParts.day || '01') + ' ' + (dParts.month || 'December'),
                dateShort: (sParts.weekday || 'Fri') + ', ' + (sParts.month || 'Dec') + ' ' + (sParts.day || '01')
            };
        } catch (err) {
            const hh24 = date.getHours(), mm = String(date.getMinutes()).padStart(2, '0'), hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
            const hh = String(use24h ? hh24 : hh12).padStart(2, '0'), ampm = use24h ? '' : (hh24 >= 12 ? 'PM' : 'AM');
            const fullDays = ['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];
            return { hh, mm, inline: (use24h ? hh : String(hh12)) + ':' + mm, ampm, hour24Num: hh24, monthFull: 'December', dayNum: String(date.getDate()).padStart(2, '0'), yearNum: date.getFullYear(), weekdayUpper: fullDays[date.getDay()], dateFull: date.toDateString(), dateShort: date.toDateString() };
        }
    }

    function getGreetingPhrase(hour24) {
        if (hour24 >= 5 && hour24 < 12) return 'Good morning';
        if (hour24 >= 12 && hour24 < 17) return 'Good afternoon';
        if (hour24 >= 17 && hour24 < 20) return 'Good evening';
        return 'Good night';
    }

    function renderPfpEverywhere() {
        const name = (state.username || 'User').trim() || 'User';
        const initial = name.charAt(0).toUpperCase() || 'U';
        const hasImg = Boolean(state.pfpDataUrl);
        document.querySelectorAll('#lock-screen [data-user-pfp]').forEach(el => {
            if (hasImg) el.innerHTML = '<img src="' + state.pfpDataUrl + '" alt="PFP">';
            else el.textContent = initial;
        });
    }

    function renderBentoCalendar(parts) {
        const monthEl = document.getElementById('bento-cal-month');
        const yearEl = document.getElementById('bento-cal-year');
        const gridEl = document.getElementById('bento-cal-grid');
        if (!gridEl) return;
        if (monthEl) monthEl.textContent = parts.monthFull;
        if (yearEl) yearEl.textContent = String(parts.yearNum);
        const mIdx = new Date(parts.monthFull + ' 1, ' + parts.yearNum).getMonth();
        const validMonth = isNaN(mIdx) ? new Date().getMonth() : mIdx;
        const firstDay = new Date(parts.yearNum, validMonth, 1).getDay();
        const daysInMonth = new Date(parts.yearNum, validMonth + 1, 0).getDate();
        const todayNum = parseInt(parts.dayNum, 10);
        let html = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => '<div class="cal-dow">' + d + '</div>').join('');
        for (let i = 0; i < firstDay; i++) html += '<div class="cal-cell empty">0</div>';
        for (let day = 1; day <= daysInMonth; day++) html += '<div class="' + (day === todayNum ? 'cal-cell today' : 'cal-cell') + '">' + day + '</div>';
        gridEl.innerHTML = html;
    }

    function updateAllClocks() {
        const now = new Date();
        const parts = getTimeParts(now, state.timezone, state.use24h);
        const greeting = getGreetingPhrase(parts.hour24Num);
        const displayName = (state.username || 'User').trim() || 'User';
        const regObj = getRegionObj(state.timezone);
        const flagSvg = FLAGS[regObj.cc] || FLAGS.UTC;
        document.querySelectorAll('#lock-screen [data-clock-hh]').forEach(el => { el.textContent = parts.hh; });
        document.querySelectorAll('#lock-screen [data-clock-mm]').forEach(el => { el.textContent = parts.mm; });
        document.querySelectorAll('#lock-screen [data-clock-ampm]').forEach(el => { el.textContent = parts.ampm; el.style.display = parts.ampm ? '' : 'none'; });
        document.querySelectorAll('#lock-screen [data-date-full]').forEach(el => { el.textContent = parts.dateFull; });
        document.querySelectorAll('#lock-screen [data-date-short]').forEach(el => { el.textContent = parts.dateShort; });
        document.querySelectorAll('#lock-screen [data-user-greeting]').forEach(el => { el.textContent = greeting + ', ' + displayName; });
        document.querySelectorAll('#lock-screen [data-user-name]').forEach(el => { el.textContent = displayName; });
        document.querySelectorAll('#lock-screen [data-region-label]').forEach(el => { el.textContent = regObj.city; });
        document.querySelectorAll('#lock-screen [data-region-flag]').forEach(el => { el.innerHTML = flagSvg; });
        document.querySelectorAll('#lock-screen [data-format-label]').forEach(el => { el.textContent = state.use24h ? '24H' : '12H'; });
        const quickFormatVal = document.getElementById('quick-format-val');
        if (quickFormatVal) quickFormatVal.textContent = state.use24h ? 'Military (24H)' : 'Normal (12H)';
        const calKey = parts.yearNum + '-' + parts.monthFull + '-' + parts.dayNum;
        if (calKey !== lastCalKey) { lastCalKey = calKey; renderBentoCalendar(parts); }
    }

    function renderPinDots(dotsEl, length, minSlots) {
        dotsEl.innerHTML = '';
        const total = Math.max(minSlots || 4, length);
        for (let i = 0; i < total; i++) {
            const d = document.createElement('div');
            d.className = 'pin-dot' + (i < length ? ' filled' : '');
            dotsEl.appendChild(d);
        }
    }

    function buildKeypad(container, getCurrentLen, onDigit, onClear, onBackspace) {
        container.innerHTML = '';
        const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Back'];
        let clearBtnRef = null, backBtnRef = null;
        function updateSubLights() {
            const has = getCurrentLen() > 0;
            if (clearBtnRef) { clearBtnRef.classList.toggle('is-dim', !has); clearBtnRef.classList.toggle('lit', has); }
            if (backBtnRef) { backBtnRef.classList.toggle('is-dim', !has); backBtnRef.classList.toggle('lit', has); }
        }
        keys.forEach(k => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const isSub = k === 'Clear' || k === 'Back';
            btn.className = 'keypad-btn' + (isSub ? ' sub is-dim' : '');
            btn.textContent = k;
            if (k === 'Clear') clearBtnRef = btn;
            if (k === 'Back') backBtnRef = btn;
            btn.addEventListener('click', () => {
                if (k === 'Clear') onClear();
                else if (k === 'Back') onBackspace();
                else onDigit(k);
                updateSubLights();
            });
            container.appendChild(btn);
        });
        updateSubLights();
        return { updateSubLights };
    }

    function attachInteractivePatternPad(padEl, onComplete) {
        const svg = padEl.querySelector('.pattern-svg');
        const grid = padEl.querySelector('.pattern-grid');
        svg.setAttribute('viewBox', '0 0 138 138');
        grid.innerHTML = '';
        const nodes = [];
        for (let i = 0; i < 9; i++) {
            const cell = document.createElement('div');
            cell.className = 'pattern-node';
            cell.innerHTML = '<div class="pattern-ring"><div class="pattern-dot"></div></div>';
            grid.appendChild(cell);
            nodes.push(cell);
        }
        let dragging = false, seq = [], pointerPos = null;
        function getCenter(idx) {
            const rect = padEl.getBoundingClientRect(), nr = nodes[idx].getBoundingClientRect();
            return { x: (nr.left + nr.width * 0.5) - rect.left, y: (nr.top + nr.height * 0.5) - rect.top };
        }
        function redraw() {
            svg.innerHTML = '';
            if (seq.length === 0) return;
            let pathD = '';
            seq.forEach((idx, k) => { const c = getCenter(idx); pathD += (k === 0 ? 'M ' : 'L ') + c.x.toFixed(1) + ' ' + c.y.toFixed(1) + ' '; });
            if (dragging && pointerPos) pathD += 'L ' + pointerPos.x.toFixed(1) + ' ' + pointerPos.y.toFixed(1);
            const glow = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            glow.setAttribute('d', pathD); glow.setAttribute('fill', 'none'); glow.setAttribute('stroke', 'var(--lock-theme-secondary)'); glow.setAttribute('stroke-width', '7'); glow.setAttribute('stroke-linecap', 'round'); glow.setAttribute('stroke-linejoin', 'round'); glow.setAttribute('stroke-opacity', '0.18');
            svg.appendChild(glow);
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', pathD); path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'var(--lock-theme-primary)'); path.setAttribute('stroke-width', '2.4'); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round'); path.setAttribute('stroke-opacity', '0.9');
            svg.appendChild(path);
        }
        function hitTest(clientX, clientY) {
            const rect = padEl.getBoundingClientRect();
            pointerPos = { x: clientX - rect.left, y: clientY - rect.top };
            nodes.forEach((n, idx) => {
                if (seq.includes(idx)) return;
                const nr = n.getBoundingClientRect();
                if (Math.hypot(clientX - (nr.left + nr.width * 0.5), clientY - (nr.top + nr.height * 0.5)) < 18) { seq.push(idx); n.classList.add('hit'); }
            });
            redraw();
        }
        function clearPad() { seq = []; nodes.forEach(n => n.classList.remove('hit')); svg.innerHTML = ''; }
        padEl.addEventListener('pointerdown', e => { e.preventDefault(); clearPad(); dragging = true; padEl.setPointerCapture(e.pointerId); hitTest(e.clientX, e.clientY); });
        padEl.addEventListener('pointermove', e => { if (dragging) hitTest(e.clientX, e.clientY); });
        const finishDrag = () => { if (!dragging) return; dragging = false; pointerPos = null; redraw(); onComplete(seq.slice(), clearPad); };
        padEl.addEventListener('pointerup', finishDrag);
        padEl.addEventListener('pointercancel', finishDrag);
        return { clear: clearPad };
    }

    function renderPinLockWidget(container, cardEl) {
        let enteredPin = '', ctrl = null;
        const dots = document.createElement('div'); dots.className = 'pin-dots-bar';
        const keypad = document.createElement('div'); keypad.className = 'keypad-grid lock-compact';
        const err = document.createElement('div'); err.className = 'auth-error-label';
        function sync() { renderPinDots(dots, enteredPin.length, Math.max(4, (state.secret || '').length || 4)); if (ctrl) ctrl.updateSubLights(); }
        ctrl = buildKeypad(keypad, () => enteredPin.length, digit => {
            err.textContent = '';
            if (enteredPin.length < 6) enteredPin += digit;
            sync();
            if (enteredPin.length === (state.secret || '').length) {
                if (enteredPin === state.secret) attemptUnlock(enteredPin, null, cardEl, err);
                else setTimeout(() => { attemptUnlock(enteredPin, null, cardEl, err); enteredPin = ''; sync(); }, 140);
            }
        }, () => { enteredPin = ''; err.textContent = ''; sync(); }, () => { enteredPin = enteredPin.slice(0, -1); sync(); });
        sync();
        container.appendChild(dots); container.appendChild(keypad); container.appendChild(err);
    }

    function renderPatternLockWidget(container, cardEl) {
        const pad = document.createElement('div');
        pad.className = 'pattern-pad compact';
        pad.innerHTML = '<svg class="pattern-svg"></svg><div class="pattern-grid"></div>';
        const err = document.createElement('div'); err.className = 'auth-error-label';
        container.appendChild(pad); container.appendChild(err);
        attachInteractivePatternPad(pad, (seq, clearFn) => {
            if (seq.length === 0) return;
            const entered = seq.join('-');
            if (entered === state.secret) attemptUnlock(entered, null, cardEl, err);
            else { clearFn(); if (cardEl) { cardEl.classList.remove('gentle-nudge'); void cardEl.offsetWidth; cardEl.classList.add('gentle-nudge'); } err.textContent = 'Incorrect pattern'; }
        });
    }

    function renderAuthControlsInContainer(containerId, compact) {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.innerHTML = '';
        if (compact) {
            const popover = document.getElementById('minimal-auth-popover');
            if (popover) { popover.innerHTML = ''; popover.classList.remove('open'); }
            if (!state.securityEnabled) {
                const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'minimal-pill-btn';
                btn.innerHTML = '<span>Unlock</span><i class="fa-solid fa-arrow-right"></i>';
                btn.addEventListener('click', () => attemptUnlock('', null, null, null));
                container.appendChild(btn); return;
            }
            if (state.securityType === 'password') {
                const inp = document.createElement('input'); inp.type = 'password'; inp.className = 'minimal-pill-input lock-pass-field'; inp.placeholder = 'Password'; inp.autocomplete = 'off';
                const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'minimal-pill-btn'; btn.innerHTML = '<i class="fa-solid fa-arrow-right"></i>';
                const sub = () => attemptUnlock(inp.value, inp, container.closest('#minimal-auth-card'), null);
                btn.addEventListener('click', sub);
                inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sub(); } });
                container.appendChild(inp); container.appendChild(btn); return;
            }
            const toggleBtn = document.createElement('button'); toggleBtn.type = 'button'; toggleBtn.className = 'minimal-pill-btn';
            toggleBtn.innerHTML = '<span>' + (state.securityType === 'pin' ? 'Enter PIN' : 'Draw Pattern') + '</span><i class="fa-solid fa-chevron-up"></i>';
            toggleBtn.addEventListener('click', e => { e.stopPropagation(); if (popover) popover.classList.toggle('open'); });
            container.appendChild(toggleBtn);
            if (popover) { if (state.securityType === 'pin') renderPinLockWidget(popover, popover); else renderPatternLockWidget(popover, popover); }
            return;
        }
        if (!state.securityEnabled) {
            const err = document.createElement('div'); err.className = 'auth-error-label';
            const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'auth-instant-btn';
            btn.innerHTML = '<span>Unlock</span><i class="fa-solid fa-arrow-right"></i>';
            btn.addEventListener('click', () => attemptUnlock('', null, null, null));
            container.appendChild(btn);
            container.appendChild(err);
            return;
        }
        const card = container.closest('.auth-glass-card, .stacked-user-card, .bento-card, .classic-center-profile');
        if (state.securityType === 'pattern') { renderPatternLockWidget(container, card); return; }
        if (state.securityType === 'pin') { renderPinLockWidget(container, card); return; }
        const wrap = document.createElement('div'); wrap.className = 'auth-pill-input-wrap';
        const inp = document.createElement('input'); inp.type = 'password'; inp.className = 'auth-pill-input lock-pass-field'; inp.placeholder = 'Password'; inp.autocomplete = 'off';
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'auth-submit-circle'; btn.innerHTML = '<i class="fa-solid fa-arrow-right"></i>';
        const err = document.createElement('div'); err.className = 'auth-error-label';
        const sub = () => attemptUnlock(inp.value, inp, card, err);
        btn.addEventListener('click', sub);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sub(); } });
        inp.addEventListener('input', () => { inp.classList.remove('err-ring'); err.textContent = ''; });
        wrap.appendChild(inp); wrap.appendChild(btn); container.appendChild(wrap); container.appendChild(err);
    }

    function buildAllAuthForms() {
        ['sddm-auth-form', 'stacked-auth-form', 'bento-auth-form', 'classic-auth-form'].forEach(id => renderAuthControlsInContainer(id, false));
        renderAuthControlsInContainer('minimal-auth-controls', true);
    }

    function attemptUnlock(enteredSecret, inputEl, cardEl, errEl) {
        if (state.securityEnabled && enteredSecret !== state.secret) {
            if (cardEl) { cardEl.classList.remove('gentle-nudge'); void cardEl.offsetWidth; cardEl.classList.add('gentle-nudge'); }
            if (inputEl) { inputEl.value = ''; inputEl.classList.add('err-ring'); inputEl.focus(); }
            if (errEl) errEl.textContent = state.securityType === 'pin' ? 'Incorrect PIN' : (state.securityType === 'pattern' ? 'Incorrect pattern' : 'Incorrect password');
            return;
        }
        closeDrawers();
        resetSddmInstant();
        window.unlockSystem(true);
    }

    function resetSddmInstant() {
        const lockScr = document.getElementById('lock-screen'), clockEl = document.getElementById('sddm-clock-el');
        if (lockScr) lockScr.classList.remove('sddm-auth-open', 'backdrop-blurred');
        if (clockEl) { clockEl.style.transition = ''; clockEl.style.transform = ''; }
    }

    function setSddmAuthOpen(open) {
        const lockScr = document.getElementById('lock-screen'), clockEl = document.getElementById('sddm-clock-el'), pane = document.getElementById('sddm-pane');
        if (!lockScr || !clockEl || !pane || state.lockMode !== 'sddm') return;
        if (open === lockScr.classList.contains('sddm-auth-open')) return;
        if (open) {
            clockEl.style.transition = 'none'; clockEl.style.transform = 'none';
            const clkRect = clockEl.getBoundingClientRect(), paneRect = pane.getBoundingClientRect(), cardSlot = document.getElementById('sddm-auth-card-slot'), cardEl = document.getElementById('sddm-auth-card');
            const scale = 0.56, scaledClockH = clkRect.height * scale, cardH = cardEl ? cardEl.offsetHeight : 290;
            const groupTop = Math.max(4, (paneRect.height - (scaledClockH + 14 + cardH)) * 0.5);
            const dx = (paneRect.width * 0.5) - ((clkRect.left - paneRect.left) + clkRect.width * 0.5);
            const dy = (groupTop + scaledClockH * 0.5) - ((clkRect.top - paneRect.top) + clkRect.height * 0.5);
            cardSlot.style.marginTop = Math.round(scaledClockH + 18) + 'px';
            void clockEl.offsetWidth;
            lockScr.classList.add('sddm-auth-open', 'backdrop-blurred');
            clockEl.style.transition = 'transform 0.56s cubic-bezier(0.22, 1, 0.36, 1)';
            clockEl.style.transform = 'translate3d(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px, 0) scale(' + scale + ')';
            setTimeout(() => { if (lockScr.classList.contains('sddm-auth-open')) { const inp = document.querySelector('#sddm-auth-form .lock-pass-field'); if (inp) inp.focus(); } }, 300);
        } else {
            lockScr.classList.remove('sddm-auth-open', 'backdrop-blurred');
            clockEl.style.transition = 'transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)';
            clockEl.style.transform = 'translate3d(0px, 0px, 0) scale(1)';
        }
    }

    function promptAuth(message) {
        closeDrawers();
        if (state.lockMode === 'sddm') {
            setSddmAuthOpen(true);
        } else if (state.lockMode === 'minimal') {
            const pop = document.getElementById('minimal-auth-popover');
            if (pop && state.securityEnabled && state.securityType !== 'password') pop.classList.add('open');
            const minInp = document.querySelector('#minimal-auth-controls .lock-pass-field');
            if (minInp) minInp.focus();
        }
        const activeFormId = state.lockMode === 'sddm' ? 'sddm-auth-form'
            : state.lockMode === 'stacked' ? 'stacked-auth-form'
            : state.lockMode === 'bento' ? 'bento-auth-form'
            : state.lockMode === 'classic' ? 'classic-auth-form'
            : 'minimal-auth-popover';
        const errEl = document.querySelector('#' + activeFormId + ' .auth-error-label');
        if (errEl && message) {
            errEl.style.color = 'var(--lock-theme-primary)';
            errEl.textContent = message;
        }
        const inp = document.querySelector('#' + activeFormId + ' .lock-pass-field');
        if (inp) setTimeout(() => inp.focus(), 120);
    }

    function buildModeCards() {
        const grid = document.getElementById('modes-grid');
        if (!grid) return;
        grid.innerHTML = '';
        LOCK_MODES.forEach(m => {
            const card = document.createElement('div');
            card.className = 'mode-option-card' + (state.lockMode === m.id ? ' selected' : '');
            card.innerHTML = '<div class="mode-mini-wireframe">' + m.wire + '</div><div class="mode-option-label"><span>' + m.name + '</span>' + (state.lockMode === m.id ? '<i class="fa-solid fa-check" style="font-size:10px;"></i>' : '') + '</div>';
            card.addEventListener('click', () => switchLockMode(m.id));
            grid.appendChild(card);
        });
    }

    function buildThemeDots() {
        const row = document.getElementById('theme-dots-row');
        if (!row) return;
        row.innerHTML = '';
        THEMES.forEach(t => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'theme-swatch' + (state.theme === t.id ? ' selected' : '');
            btn.title = t.name;
            btn.style.background = 'linear-gradient(135deg, ' + t.primary + ' 50%, ' + t.secondary + ' 50%)';
            btn.addEventListener('click', () => applyTheme(t.id));
            row.appendChild(btn);
        });
    }

    function applyLockMode(modeId) {
        const modeMap = { sddm: 'sddm', centered: 'sddm', stacked: 'stacked', bento: 'bento', 'left-column': 'bento', minimal: 'minimal', minimalist: 'minimal', classic: 'classic', clean: 'classic' };
        const mapped = modeMap[modeId] || 'sddm';
        state.lockMode = mapped;
        saveState();
        resetSddmInstant();
        const lockScr = document.getElementById('lock-screen');
        if (lockScr) lockScr.setAttribute('data-mode', mapped);
        buildModeCards();
    }

    function switchLockMode(modeId) {
        if (state.lockMode === modeId || isSwitchingMode) return;
        isSwitchingMode = true;
        const stage = document.getElementById('lock-stage-wrapper');
        resetSddmInstant();
        if (stage) stage.classList.add('morphing');
        setTimeout(() => {
            applyLockMode(modeId);
            if (window.updateSysSetting) window.updateSysSetting('lockLayout', modeId);
            if (stage) { void stage.offsetWidth; stage.classList.remove('morphing'); }
            setTimeout(() => { isSwitchingMode = false; }, 280);
        }, 220);
    }

    function closeDrawers() {
        const mp = document.getElementById('mode-panel');
        const np = document.getElementById('noti-popover');
        const minPop = document.getElementById('minimal-auth-popover');
        if (mp) mp.classList.remove('open');
        if (np) np.classList.remove('open');
        if (minPop) minPop.classList.remove('open');
    }

    function syncNotifications(animateLabel) {
        const list = document.getElementById('noti-list');
        const countLabel = document.getElementById('noti-count-label');
        const bellStack = document.getElementById('noti-bell-stack');
        const items = Array.isArray(window.notificationHistory) ? window.notificationHistory : [];
        if (bellStack) bellStack.classList.toggle('is-muted', !!state.dnd);
        if (countLabel) {
            const nextText = state.dnd ? 'Muted' : String(items.length);
            if (animateLabel && countLabel.textContent !== nextText) {
                countLabel.classList.add('switching');
                setTimeout(() => { countLabel.textContent = nextText; countLabel.classList.remove('switching'); }, 160);
            } else {
                countLabel.textContent = nextText;
            }
        }
        if (!list) return;
        list.innerHTML = '';
        if (items.length === 0) {
            const empty = document.createElement('div');
            empty.style.cssText = 'padding:18px 8px;text-align:center;font-size:12px;color:var(--lock-text-muted);';
            empty.textContent = 'All caught up';
            list.appendChild(empty);
            return;
        }
        for (let i = items.length - 1; i >= 0; i--) {
            const n = items[i];
            const idx = i;
            const card = document.createElement('div');
            card.className = 'noti-item';
            card.innerHTML = '<div class="noti-body-col"><div class="noti-item-head"><span></span><span style="font-size:10.5px;color:var(--lock-text-muted);font-weight:500;"></span></div><span></span></div><button type="button" class="noti-dismiss-btn" aria-label="Dismiss"><i class="fa-solid fa-xmark"></i></button>';
            card.querySelector('.noti-item-head span:first-child').textContent = n.appTitle || n.title || 'System';
            card.querySelector('.noti-item-head span:last-child').textContent = n.title || '';
            card.querySelector('.noti-body-col > span').textContent = n.body || '';
            card.querySelector('.noti-dismiss-btn').addEventListener('click', e => {
                e.stopPropagation();
                card.classList.add('dismissing');
                setTimeout(() => {
                    if (Array.isArray(window.notificationHistory)) {
                        window.notificationHistory.splice(idx, 1);
                        try { localStorage.setItem('figure_notification_history', JSON.stringify(window.notificationHistory)); } catch (err) {}
                        if (typeof Hubertloadnotificationhistorynn === 'function') Hubertloadnotificationhistorynn();
                    }
                    syncNotifications(true);
                }, 240);
            });
            list.appendChild(card);
        }
    }

    function initLockBattery() {
        const rect = document.getElementById('lock-battery-rect');
        const pct = document.getElementById('lock-battery-pct');
        const bolt = document.getElementById('lock-battery-bolt');
        if ('getBattery' in navigator) {
            navigator.getBattery().then(bat => {
                const update = () => {
                    const level = Math.max(0.05, Math.min(1, bat.level));
                    if (pct) pct.textContent = Math.round(bat.level * 100) + '%';
                    if (rect) rect.setAttribute('width', (15.8 * level).toFixed(2));
                    if (bolt) bolt.style.display = bat.charging ? 'inline-block' : 'none';
                };
                update();
                bat.addEventListener('levelchange', update);
                bat.addEventListener('chargingchange', update);
            }).catch(() => {});
        }
    }

    function applyBackdropSelection(bgKey, skipSave) {
        state.backdrop = bgKey || 'wallpaper';
        if (!skipSave) saveState();
        const canvasEl = document.getElementById('ambient-canvas');
        const vidEl = document.getElementById('lock-video');
        const imgEl = document.getElementById('lock-img');
        const lockScr = document.getElementById('lock-screen');

        if (state.backdrop === 'wallpaper') {
            if (canvasEl) canvasEl.style.display = 'none';
            let lockKey = sysConfig.lockWallpaper || 'green';
            let target = wallpaperRegistry[lockKey];
            if (target && vidEl && imgEl) {
                applyMediaToElements(getAbsoluteMediaUrl(target.url), vidEl, imgEl, false);
                if (lockScr && lockScr.classList.contains('active') && !sysConfig.performanceMode && vidEl.style.display !== 'none' && vidEl.paused) {
                    vidEl.play().catch(() => {});
                }
            }
        } else {
            if (vidEl) { vidEl.pause(); vidEl.style.display = 'none'; }
            if (imgEl) imgEl.style.display = 'none';
            if (canvasEl) canvasEl.style.display = 'block';
        }
        document.querySelectorAll('#backdrop-chips .chip-btn').forEach(btn => btn.classList.toggle('selected', btn.getAttribute('data-bg') === state.backdrop));
    }

    function initAmbientCanvas() {
        if (ambientAnimStarted) return;
        const canvas = document.getElementById('ambient-canvas');
        if (!canvas) return;
        ambientAnimStarted = true;
        const ctx = canvas.getContext('2d');
        let w = canvas.width = window.innerWidth, h = canvas.height = window.innerHeight, t = 0;
        const pointer = { x: w * 0.5, y: h * 0.5, tx: w * 0.5, ty: h * 0.5 };
        let curRgb = [255, 255, 255];

        const fieldStars = [];
        for (let i = 0; i < 48; i++) fieldStars.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.1, phase: Math.random() * Math.PI * 2, speed: 0.5 + Math.random() * 1.0 });

        const meteors = [];
        let meteorTimer = 0;
        function spawnMeteor() {
            const startX = w * (0.25 + Math.random() * 0.8), startY = h * (-0.04 + Math.random() * 0.34), angle = Math.PI * (0.72 + Math.random() * 0.1), spd = 8.2 + Math.random() * 4.8;
            meteors.push({ x: startX, y: startY, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd, len: 112 + Math.random() * 82, life: 0, maxLife: 56 + Math.random() * 30 });
        }
        spawnMeteor();

        window.addEventListener('resize', () => { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; });
        window.addEventListener('mousemove', e => { pointer.tx = e.clientX; pointer.ty = e.clientY; });

        function drawStarsPass(tr, tg, tb, px, py) {
            const nebulaA = ctx.createRadialGradient(w * 0.28 + px * 0.3, h * 0.25 + py * 0.3, 10, w * 0.28 + px * 0.3, h * 0.25 + py * 0.3, Math.max(w, h) * 0.55);
            nebulaA.addColorStop(0, 'rgba(' + tr + ',' + tg + ',' + tb + ', 0.048)');
            nebulaA.addColorStop(1, 'rgba(5, 5, 7, 0)');
            ctx.fillStyle = nebulaA; ctx.fillRect(0, 0, w, h);

            for (let i = 0; i < fieldStars.length; i++) {
                const s = fieldStars[i], sx = s.x * w + px * 0.14, sy = s.y * h + py * 0.14;
                const tw = 0.14 + 0.26 * (0.5 + 0.5 * Math.sin(t * s.speed * 3 + s.phase));
                ctx.beginPath(); ctx.arc(sx, sy, s.r * 2.2, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(' + tr + ',' + tg + ',' + tb + ',' + (tw * 0.28).toFixed(3) + ')'; ctx.fill();
                ctx.beginPath(); ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(255, 255, 255, ' + tw.toFixed(3) + ')'; ctx.fill();
            }

            meteorTimer++;
            if (meteorTimer > 48) { meteorTimer = 0; if (meteors.length < 3) spawnMeteor(); }
            for (let i = meteors.length - 1; i >= 0; i--) {
                const m = meteors[i];
                m.x += m.vx; m.y += m.vy; m.life++;
                const prog = m.life / m.maxLife, c = Math.max(0, Math.min(1, prog < 0.2 ? prog * 5 : (1 - prog) * 1.25));
                const spdNorm = Math.hypot(m.vx, m.vy), tailX = m.x - (m.vx / spdNorm) * m.len, tailY = m.y - (m.vy / spdNorm) * m.len;
                const coreGrad = ctx.createLinearGradient(tailX, tailY, m.x, m.y);
                coreGrad.addColorStop(0, 'rgba(' + tr + ',' + tg + ',' + tb + ', 0)');
                coreGrad.addColorStop(0.65, 'rgba(' + tr + ',' + tg + ',' + tb + ',' + (c * 0.45).toFixed(3) + ')');
                coreGrad.addColorStop(1, 'rgba(255, 255, 255, ' + (c * 0.94).toFixed(3) + ')');
                ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(m.x, m.y);
                ctx.strokeStyle = coreGrad; ctx.lineWidth = 1.9; ctx.lineCap = 'round'; ctx.stroke();
                if (m.life >= m.maxLife || m.x < -140 || m.y > h + 140) meteors.splice(i, 1);
            }
        }

        function draw() {
            const lockScr = document.getElementById('lock-screen');
            if (!lockScr || !lockScr.classList.contains('active') || state.backdrop === 'wallpaper') {
                requestAnimationFrame(draw);
                return;
            }
            t += 0.008;
            pointer.x += (pointer.tx - pointer.x) * 0.045;
            pointer.y += (pointer.ty - pointer.y) * 0.045;
            const targetRgb = getThemeRgb();
            curRgb[0] += (targetRgb[0] - curRgb[0]) * 0.06; curRgb[1] += (targetRgb[1] - curRgb[1]) * 0.06; curRgb[2] += (targetRgb[2] - curRgb[2]) * 0.06;
            const tr = Math.round(curRgb[0]), tg = Math.round(curRgb[1]), tb = Math.round(curRgb[2]);
            ctx.fillStyle = '#050507'; ctx.fillRect(0, 0, w, h);
            const px = (pointer.x / Math.max(1, w) - 0.5) * 34, py = (pointer.y / Math.max(1, h) - 0.5) * 34;
            const mode = state.backdrop;

            if (mode === 'silk') {
                for (let i = 0; i < 5; i++) {
                    const phase = t * 0.5 + i * 0.78, baseY = h * (0.34 + i * 0.12) + py * (0.18 + i * 0.08);
                    ctx.beginPath(); ctx.moveTo(0, h);
                    for (let x = 0; x <= w; x += 24) ctx.lineTo(x, baseY + Math.sin(x * 0.0028 + phase) * 52 + Math.cos(x * 0.0017 - phase * 0.7) * 28);
                    ctx.lineTo(w, h); ctx.closePath();
                    const grad = ctx.createLinearGradient(0, baseY - 70, 0, h);
                    grad.addColorStop(0, 'rgba(' + tr + ',' + tg + ',' + tb + ',' + (0.065 - i * 0.008) + ')');
                    grad.addColorStop(0.22, 'rgba(18, 18, 22, 0.35)');
                    grad.addColorStop(1, '#050507');
                    ctx.fillStyle = grad; ctx.fill();
                }
            } else if (mode === 'monolith') {
                ctx.save(); ctx.translate(w * 0.5 + px * 0.65, h * 0.5 + py * 0.65); ctx.rotate(-0.34);
                for (let i = -3; i <= 3; i++) {
                    const bx = i * 195 + Math.sin(t * 0.4 + i) * 34;
                    const g = ctx.createLinearGradient(bx - 65, -h, bx + 65, h);
                    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(' + tr + ',' + tg + ',' + tb + ',' + (0.048 - Math.abs(i) * 0.008) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
                    ctx.fillStyle = g; ctx.fillRect(bx - 65, -h, 130, h * 2);
                }
                ctx.restore();
            } else if (mode === 'prism') {
                const cx = w * 0.68 + px * 0.35, cy = h * 0.52 + py * 0.35;
                for (let i = 0; i < 7; i++) {
                    const rad = Math.min(w, h) * (0.24 + i * 0.14), rot = t * (0.35 + i * 0.05) + i * 0.72, span = Math.PI * (0.65 + (i % 3) * 0.18);
                    ctx.beginPath(); ctx.arc(cx, cy, rad, rot, rot + span);
                    ctx.strokeStyle = 'rgba(' + tr + ',' + tg + ',' + tb + ',' + (0.075 - i * 0.007).toFixed(3) + ')';
                    ctx.lineWidth = 18 - i * 1.6; ctx.lineCap = 'round'; ctx.stroke();
                }
            } else if (mode === 'stars') {
                drawStarsPass(tr, tg, tb, px, py);
            }
            requestAnimationFrame(draw);
        }
        requestAnimationFrame(draw);
    }

    function bindLockEvents() {
        const sddmPane = document.getElementById('sddm-pane');
        if (sddmPane) {
            sddmPane.addEventListener('click', e => {
                const lockScr = document.getElementById('lock-screen');
                if (!lockScr || !lockScr.classList.contains('active') || state.lockMode !== 'sddm') return;
                if (Date.now() - lastLockEnteredAt < 400) return;
                if (e.target.closest('#sddm-auth-card')) return;
                if (document.getElementById('mode-panel').classList.contains('open')) return;
                if (!lockScr.classList.contains('sddm-auth-open')) setSddmAuthOpen(true);
            });
        }

        const cancelBtn = document.getElementById('sddm-cancel-btn');
        if (cancelBtn) cancelBtn.addEventListener('click', e => { e.stopPropagation(); setSddmAuthOpen(false); });

        const modeBtn = document.getElementById('toggle-mode-panel-btn');
        if (modeBtn) {
            modeBtn.addEventListener('click', e => {
                e.stopPropagation();
                const noti = document.getElementById('noti-popover');
                if (noti) noti.classList.remove('open');
                document.getElementById('mode-panel').classList.toggle('open');
            });
        }

        const closeModeBtn = document.getElementById('close-mode-panel-btn');
        if (closeModeBtn) closeModeBtn.addEventListener('click', () => document.getElementById('mode-panel').classList.remove('open'));

        document.querySelectorAll('#backdrop-chips .chip-btn').forEach(btn => {
            btn.addEventListener('click', () => applyBackdropSelection(btn.getAttribute('data-bg')));
        });

        const chgWpBtn = document.getElementById('lock-change-wallpaper-btn');
        if (chgWpBtn) {
            chgWpBtn.addEventListener('click', e => {
                e.stopPropagation();
                closeDrawers();
                if (!isDesktopActive) {
                    pendingPostUnlockAction = 'open_settings_wallpapers';
                    promptAuth('Unlock to change wallpaper');
                } else {
                    try { localStorage.setItem('figure_settings_open_tab', 'wallpapers'); } catch(err) {}
                    openWindow('settings');
                    setTimeout(() => {
                        let sf = document.getElementById('frame-settings');
                        if (sf && sf.contentWindow) {
                            try { sf.contentWindow.postMessage({ type: 'OPEN_SETTINGS_TAB', tab: 'wallpapers' }, '*'); } catch(err) {}
                        }
                    }, 200);
                }
            });
        }

        const fmtBtn = document.getElementById('quick-toggle-format-btn');
        if (fmtBtn) {
            fmtBtn.addEventListener('click', () => {
                state.use24h = !state.use24h;
                saveState();
                if (window.updateSysSetting) window.updateSysSetting('use24h', state.use24h);
                updateAllClocks();
            });
        }

        const rerunBtn = document.getElementById('rerun-setup-btn');
        if (rerunBtn) {
            rerunBtn.addEventListener('click', () => {
                state.setupCompleted = false;
                saveState();
                if (window.location.protocol === 'file:') {
                    window.location.replace('set-up.html');
                } else {
                    const p = window.location.pathname || '/';
                    let base = p.replace(/\/index\.html$/i, '/');
                    if (!base.endsWith('/')) base += '/';
                    window.location.replace(window.location.origin + base + 'set-up');
                }
            });
        }

        const notiBtn = document.getElementById('toggle-noti-btn');
        if (notiBtn) {
            notiBtn.addEventListener('click', e => {
                e.stopPropagation();
                const mp = document.getElementById('mode-panel');
                if (mp) mp.classList.remove('open');
                document.getElementById('noti-popover').classList.toggle('open');
                syncNotifications(false);
            });
        }

        const clrNotiBtn = document.getElementById('clear-noti-btn');
        if (clrNotiBtn) {
            clrNotiBtn.addEventListener('click', () => {
                const items = document.querySelectorAll('#noti-list .noti-item');
                if (items.length === 0) return;
                items.forEach((el, idx) => setTimeout(() => el.classList.add('dismissing'), idx * 55));
                setTimeout(() => {
                    if (typeof Hubertclearnotificationhistorynn === 'function') Hubertclearnotificationhistorynn();
                    syncNotifications(true);
                }, items.length * 55 + 220);
            });
        }

        const dndBtn = document.getElementById('btn-dnd');
        if (dndBtn) {
            dndBtn.addEventListener('click', e => {
                e.stopPropagation();
                state.dnd = !state.dnd;
                saveState();
                syncNotifications(true);
                dndBtn.classList.toggle('active-state', state.dnd);
            });
        }

        const rstBtn = document.getElementById('btn-restart');
        if (rstBtn) {
            rstBtn.addEventListener('click', e => {
                e.stopPropagation();
                closeDrawers(); resetSddmInstant();
                const curtain = document.getElementById('power-curtain'), bootRing = document.getElementById('boot-logo-ring'), offSeq = document.getElementById('poweroff-sequence');
                offSeq.style.display = 'none'; bootRing.style.display = 'flex'; curtain.classList.add('active');
                setTimeout(() => { curtain.classList.remove('active'); onShowLockScreen(); }, 1150);
            });
        }

        const pwrBtn = document.getElementById('btn-poweroff');
        if (pwrBtn) {
            pwrBtn.addEventListener('click', e => {
                e.stopPropagation();
                closeDrawers();
                const curtain = document.getElementById('power-curtain'), oled = document.getElementById('oled-line'), bootRing = document.getElementById('boot-logo-ring'), offSeq = document.getElementById('poweroff-sequence');
                bootRing.style.display = 'none'; offSeq.style.display = 'flex';
                oled.classList.remove('flash'); void oled.offsetWidth; oled.classList.add('flash');
                curtain.classList.add('active');
            });
        }

        const curtainEl = document.getElementById('power-curtain');
        if (curtainEl) {
            curtainEl.addEventListener('click', () => {
                if (document.getElementById('boot-logo-ring').style.display === 'flex') return;
                curtainEl.classList.remove('active');
                resetSddmInstant();
            });
        }

        document.addEventListener('click', e => {
            const modePanel = document.getElementById('mode-panel'), notiPop = document.getElementById('noti-popover'), minPop = document.getElementById('minimal-auth-popover');
            if (modePanel && modePanel.classList.contains('open') && !e.target.closest('#mode-panel') && !e.target.closest('#toggle-mode-panel-btn')) modePanel.classList.remove('open');
            if (notiPop && notiPop.classList.contains('open') && !e.target.closest('#noti-popover') && !e.target.closest('#toggle-noti-btn')) notiPop.classList.remove('open');
            if (minPop && minPop.classList.contains('open') && !e.target.closest('.minimal-dock-wrap')) minPop.classList.remove('open');
        });

        window.addEventListener('keydown', e => {
            const lockScr = document.getElementById('lock-screen');
            if (!lockScr || !lockScr.classList.contains('active') || bootActive) return;
            if (e.repeat || (Date.now() - lastLockEnteredAt < 650)) return;
            const curtain = document.getElementById('power-curtain');
            if (curtain && curtain.classList.contains('active')) return;
            if (e.key === 'Escape') { closeDrawers(); setSddmAuthOpen(false); return; }
            const activeTag = document.activeElement ? document.activeElement.tagName : '';
            if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
            if (state.lockMode === 'sddm') {
                if (!lockScr.classList.contains('sddm-auth-open')) setSddmAuthOpen(true);
                else if (e.key === 'Enter' && !state.securityEnabled) attemptUnlock('', null, null, null);
            } else if (e.key === 'Enter' && !state.securityEnabled) {
                attemptUnlock('', null, null, null);
            }
        });
    }

    function onShowLockScreen() {
        lastLockEnteredAt = Date.now();
        syncFromStorage();
        resetSddmInstant();
        buildAllAuthForms();
        closeDrawers();
    }

    function init() {
        renderLockLogos();
        syncFromStorage();
        initLockBattery();
        initAmbientCanvas();
        buildAllAuthForms();
        bindLockEvents();
    }

    return {
        init: init,
        onShowLockScreen: onShowLockScreen,
        syncFromStorage: syncFromStorage,
        applyLockMode: applyLockMode,
        applyBackdropSelection: applyBackdropSelection,
        updateClocks: updateAllClocks,
        getCurrentParts: function(date) { return getTimeParts(date || new Date(), state.timezone, state.use24h); },
        syncNotifications: syncNotifications,
        promptAuth: promptAuth,
        isLockedWithSecurity: function() { return Boolean(state.securityEnabled); },
        isCanvasBackdrop: function() { return state.backdrop !== 'wallpaper'; },
        isDnd: function() { return Boolean(state.dnd); },
        getPfp: function() { return state.pfpDataUrl || ''; }
    };
})();
