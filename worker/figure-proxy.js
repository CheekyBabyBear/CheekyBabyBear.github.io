/*
 * Figure Web proxy — a small Cloudflare Worker that lets the Figure Web
 * browser app show websites that normally refuse to load inside a frame.
 *
 * How to host it (free):
 *   1. Go to dash.cloudflare.com -> Workers & Pages -> Create -> "Hello World" Worker.
 *   2. Click "Edit code", replace everything with this file, then "Deploy".
 *   3. Copy the worker address (https://<name>.<you>.workers.dev).
 *   4. In Figure OS open Figure Web -> menu (⋮) -> Settings -> paste it in "Proxy address".
 *
 * Usage:  https://<worker>/?url=https%3A%2F%2Fexample.com%2F
 *
 * What it does:
 *   - fetches the page for you,
 *   - removes the headers that block framing (X-Frame-Options, CSP, COOP/COEP),
 *   - rewrites links, images, scripts, styles and forms so they keep going
 *     through the proxy,
 *   - adds a tiny helper script so clicks, forms, fetch() and XHR made by the
 *     page also go through the proxy, and so the browser app knows which
 *     page you're on.
 *
 * Optional: set a variable named ALLOWED_ORIGINS (Settings -> Variables) to a
 * comma separated list such as "https://cheekybabybear.github.io" so only
 * your Figure OS can use the proxy.
 */

const STRIP_HEADERS = [
  'x-frame-options',
  'content-security-policy',
  'content-security-policy-report-only',
  'cross-origin-opener-policy',
  'cross-origin-embedder-policy',
  'cross-origin-resource-policy',
  'permissions-policy',
  'strict-transport-security',
  'report-to',
  'nel',
  'content-length',
  'content-encoding',
  'transfer-encoding',
];

const SKIP_SCHEMES = /^(data:|blob:|javascript:|mailto:|tel:|about:|#)/i;

function proxify(raw, baseUrl, proxyBase) {
  if (raw == null) return raw;
  const value = String(raw).trim();
  if (!value || SKIP_SCHEMES.test(value)) return raw;
  let abs;
  try {
    abs = new URL(value, baseUrl);
  } catch (e) {
    return raw;
  }
  if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return raw;
  if (abs.href.startsWith(proxyBase)) return abs.href;
  return proxyBase + '?url=' + encodeURIComponent(abs.href);
}

function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function decodeEntities(s) {
  return String(s)
    .replace(/&amp;/g, '&')
    .replace(/&#x2F;/gi, '/')
    .replace(/&#47;/g, '/')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function rewriteCss(css, baseUrl, proxyBase) {
  return css
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, u) => {
      return 'url(' + q + proxify(u, baseUrl, proxyBase) + q + ')';
    })
    .replace(/@import\s+(['"])([^'"]+)\1/gi, (m, q, u) => {
      return '@import ' + q + proxify(u, baseUrl, proxyBase) + q;
    });
}

function rewriteSrcset(value, baseUrl, proxyBase) {
  return value
    .split(',')
    .map((part) => {
      const bits = part.trim().split(/\s+/);
      if (!bits[0]) return part;
      bits[0] = proxify(bits[0], baseUrl, proxyBase);
      return bits.join(' ');
    })
    .join(', ');
}

function clientScript(pageUrl, proxyBase) {
  // Runs inside the proxied page. Kept small and defensive.
  return `<script data-figure-proxy>(function(){
var PB=${JSON.stringify(proxyBase)};var PAGE=${JSON.stringify(pageUrl)};
function px(u){try{if(u==null)return u;u=String(u);if(/^(data:|blob:|javascript:|mailto:|tel:|about:|#)/i.test(u))return u;var a=new URL(u,PAGE);if(a.protocol!=='http:'&&a.protocol!=='https:')return u;if(a.href.indexOf(PB)===0)return a.href;return PB+'?url='+encodeURIComponent(a.href);}catch(e){return u;}}
window.__figurePx=px;
try{var of=window.fetch;if(of){window.fetch=function(i,o){try{if(typeof i==='string'||i instanceof URL){i=px(String(i));}else if(i&&i.url){i=new Request(px(i.url),i);}}catch(e){}return of.call(this,i,o);};}}catch(e){}
try{var oo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){arguments[1]=px(u);return oo.apply(this,arguments);};}catch(e){}
try{var ow=window.open;window.open=function(u,n,f){try{parent.postMessage({figureProxy:'open',url:new URL(u,PAGE).href},'*');return null;}catch(e){return ow.apply(window,arguments);}};}catch(e){}
document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a||e.defaultPrevented)return;var h=a.getAttribute('href');if(!h||/^(#|javascript:)/i.test(h))return;var t=(a.getAttribute('target')||'').toLowerCase();e.preventDefault();var dest=new URL(h,PAGE).href;if(t==='_blank'){parent.postMessage({figureProxy:'open',url:dest},'*');}else{location.href=px(h);}},true);
document.addEventListener('submit',function(e){var f=e.target;if(!f||!f.getAttribute)return;var m=(f.getAttribute('method')||'get').toLowerCase();var act=new URL(f.getAttribute('action')||PAGE,PAGE);if(m==='get'){e.preventDefault();var fd=new FormData(f);var q=new URLSearchParams();fd.forEach(function(v,k){if(typeof v==='string')q.append(k,v);});if(e.submitter&&e.submitter.name)q.append(e.submitter.name,e.submitter.value||'');act.search=q.toString();location.href=px(act.href);}else{f.setAttribute('action',px(act.href));}},true);
function report(){try{parent.postMessage({figureProxy:'nav',url:PAGE,title:document.title||''},'*');}catch(e){}}
report();window.addEventListener('load',report);
})();</script>`;
}

function rewriteHtml(html, pageUrl, proxyBase) {
  let out = html;
  // Drop page-level CSP and integrity checks (we change the files they cover).
  out = out.replace(/<meta[^>]+http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi, '');
  out = out.replace(/\sintegrity\s*=\s*("[^"]*"|'[^']*')/gi, '');
  // A page's own <base href> changes how its links resolve.
  const baseMatch = out.match(/<base[^>]+href\s*=\s*["']([^"']+)["']/i);
  let base = pageUrl;
  if (baseMatch) {
    try { base = new URL(decodeEntities(baseMatch[1]), pageUrl).href; } catch (e) {}
    out = out.replace(/<base[^>]*>/gi, '');
  }
  // Attributes that point at other files or pages.
  out = out.replace(
    /(\s(?:href|src|action|poster|data|formaction|background))\s*=\s*("([^"]*)"|'([^']*)')/gi,
    (m, attr, quoted, dq, sq) => {
      const v = dq !== undefined ? dq : sq;
      return attr + '="' + escapeAttr(proxify(decodeEntities(v), base, proxyBase)) + '"';
    }
  );
  out = out.replace(/(\s(?:srcset|imagesrcset))\s*=\s*("([^"]*)"|'([^']*)')/gi, (m, attr, quoted, dq, sq) => {
    const v = dq !== undefined ? dq : sq;
    return attr + '="' + escapeAttr(rewriteSrcset(decodeEntities(v), base, proxyBase)) + '"';
  });
  out = out.replace(/(\sstyle\s*=\s*")([^"]*)(")/gi, (m, a, css, b) => a + rewriteCss(css, base, proxyBase) + b);
  out = out.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/gi, (m, a, css, b) => a + rewriteCss(css, base, proxyBase) + b);
  // Meta refresh redirects.
  out = out.replace(/(<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["'][^;"']*;\s*url=)([^"']+)/gi, (m, a, u) => a + escapeAttr(proxify(decodeEntities(u), base, proxyBase)));
  // Inject the helper as early as possible.
  const script = clientScript(base, proxyBase);
  if (/<head[^>]*>/i.test(out)) out = out.replace(/<head[^>]*>/i, (h) => h + script);
  else if (/<html[^>]*>/i.test(out)) out = out.replace(/<html[^>]*>/i, (h) => h + script);
  else out = script + out;
  return out;
}

function originAllowed(request, env) {
  const list = (env && env.ALLOWED_ORIGINS ? String(env.ALLOWED_ORIGINS) : '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!list.length) return true;
  const ref = request.headers.get('Origin') || request.headers.get('Referer') || '';
  const self = new URL(request.url).origin;
  if (ref.startsWith(self)) return true; // pages already inside the proxy
  return list.some((o) => ref.startsWith(o));
}

function errorPage(status, title, detail) {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title>
<style>body{background:#202124;color:#e8eaed;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
div{max-width:480px;text-align:center}h1{font-size:20px}p{color:#9aa0a6;font-size:14px;line-height:1.5}</style></head>
<body><div><h1>${title}</h1><p>${detail}</p></div></body></html>`;
  return new Response(html, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'access-control-allow-origin': '*' },
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function handleRequest(request, env) {
  const reqUrl = new URL(request.url);
  const proxyBase = reqUrl.origin + '/';

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'access-control-allow-headers': request.headers.get('access-control-request-headers') || '*',
        'access-control-max-age': '86400',
      },
    });
  }

  if (!originAllowed(request, env)) {
    return errorPage(403, 'Not allowed', 'This proxy only works from its own Figure OS.');
  }

  let target = reqUrl.searchParams.get('url');

  // A page asked for a file by a path we did not rewrite (for example
  // "/static/app.js" built by a script). Work out the real site from the
  // page that asked, and send the browser there through the proxy.
  if (!target) {
    if (reqUrl.pathname === '/' && !reqUrl.search) {
      return new Response('Figure Web proxy is running. Use ?url=https://example.com', {
        headers: { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' },
      });
    }
    const ref = request.headers.get('Referer');
    let refTarget = null;
    if (ref) {
      try {
        const r = new URL(ref);
        if (r.origin === reqUrl.origin) refTarget = r.searchParams.get('url');
      } catch (e) {}
    }
    if (!refTarget) return errorPage(400, 'Missing address', 'No website address was given.');
    const fixed = new URL(reqUrl.pathname + reqUrl.search, refTarget).href;
    return Response.redirect(proxyBase + '?url=' + encodeURIComponent(fixed), 307);
  }

  let targetUrl;
  try {
    if (!/^https?:\/\//i.test(target)) target = 'https://' + target;
    targetUrl = new URL(target);
  } catch (e) {
    return errorPage(400, 'Bad address', escapeHtml(target) + ' is not a website address.');
  }
  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
    return errorPage(400, 'Bad address', 'Only http and https addresses work.');
  }

  // Forward a cleaned-up copy of the request.
  const headers = new Headers();
  for (const [k, v] of request.headers) {
    const key = k.toLowerCase();
    if (key === 'host' || key.startsWith('cf-') || key === 'x-forwarded-for' || key === 'x-real-ip' || key === 'cookie') continue;
    headers.set(k, v);
  }
  headers.set('referer', targetUrl.origin + '/');
  if (headers.has('origin')) headers.set('origin', targetUrl.origin);
  if (!headers.has('user-agent')) {
    headers.set('user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36');
  }
  // Cookies for this site are stored under a per-site name (see below).
  const jar = cookieJarName(targetUrl.hostname);
  const incoming = parseCookies(request.headers.get('cookie') || '');
  if (incoming[jar]) {
    try { headers.set('cookie', decodeURIComponent(incoming[jar])); } catch (e) {}
  }

  let upstream;
  try {
    upstream = await fetch(targetUrl.href, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'manual',
    });
  } catch (e) {
    return errorPage(502, "Can't reach this site", escapeHtml(targetUrl.hostname) + ' did not answer. Check the address and try again.');
  }

  const outHeaders = new Headers(upstream.headers);
  STRIP_HEADERS.forEach((h) => outHeaders.delete(h));
  outHeaders.set('access-control-allow-origin', '*');
  outHeaders.delete('set-cookie');

  // Keep the site's cookies, packed into one cookie per site on the proxy.
  const setCookies = typeof upstream.headers.getSetCookie === 'function' ? upstream.headers.getSetCookie() : [];
  if (setCookies.length) {
    const merged = Object.assign({}, parseCookies(incoming[jar] ? safeDecode(incoming[jar]) : ''));
    setCookies.forEach((sc) => {
      const pair = sc.split(';')[0];
      const i = pair.indexOf('=');
      if (i > 0) merged[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
    });
    const packed = Object.keys(merged).map((k) => k + '=' + merged[k]).join('; ');
    if (packed.length < 3800) {
      outHeaders.append('set-cookie', jar + '=' + encodeURIComponent(packed) + '; Path=/; Secure; SameSite=None; Max-Age=2592000');
    }
  }

  // Redirects stay inside the proxy.
  const loc = upstream.headers.get('location');
  if (loc && upstream.status >= 300 && upstream.status < 400) {
    outHeaders.set('location', proxify(loc, targetUrl.href, proxyBase));
    return new Response(null, { status: upstream.status, headers: outHeaders });
  }

  const type = (upstream.headers.get('content-type') || '').toLowerCase();
  if (type.includes('text/html')) {
    const html = await upstream.text();
    const body = rewriteHtml(html, upstream.url || targetUrl.href, proxyBase);
    outHeaders.set('content-type', 'text/html; charset=utf-8');
    return new Response(body, { status: upstream.status, headers: outHeaders });
  }
  if (type.includes('text/css')) {
    const css = await upstream.text();
    outHeaders.set('content-type', 'text/css; charset=utf-8');
    return new Response(rewriteCss(css, upstream.url || targetUrl.href, proxyBase), { status: upstream.status, headers: outHeaders });
  }
  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}

function cookieJarName(host) {
  return 'fpx_' + host.replace(/[^a-z0-9]/gi, '_');
}

function safeDecode(s) {
  try { return decodeURIComponent(s); } catch (e) { return ''; }
}

function parseCookies(str) {
  const out = {};
  String(str).split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  });
  return out;
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
  // Used by the tests only.
  _internals: { proxify, rewriteCss, rewriteHtml },
};
