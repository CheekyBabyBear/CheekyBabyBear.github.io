# Figure Web proxy

Figure Web (the browser app in Figure OS) sends every website through this
proxy. Most big sites (Google, YouTube, Reddit, Roblox, GitHub…) refuse to be
shown inside another page, and the proxy is what lets them show up.

GitHub Pages can only serve files, it can't run a proxy, so the proxy runs on
Cloudflare Workers instead. It's free and you only set it up once.

## Option A: one click

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/CheekyBabyBear/cheekybabybear.github.io/tree/main/worker)

Sign in to Cloudflare (a free account), click **Deploy**, and copy the
address it gives you, like `https://figure-proxy.<you>.workers.dev`.
(This button works once this folder is on the `main` branch.)

## Option B: copy and paste

1. Sign in at <https://dash.cloudflare.com>.
2. **Workers & Pages** → **Create** → **Create Worker** → **Deploy**.
3. **Edit code**, replace everything with [`figure-proxy.js`](figure-proxy.js),
   then **Deploy** again.
4. Copy the worker's address.

## Turn it on in Figure OS

Pick one:

- **For every device (recommended):** open `script/Apps/Web/index.html`, find
  `var DEFAULT_PROXY = '';` and put your address between the quotes, for
  example `var DEFAULT_PROXY = 'https://figure-proxy.you.workers.dev';`.
  Commit it, and Figure Web uses the proxy everywhere.
- **Just this device:** in Figure Web open **⋮** → **Settings**, paste the
  address in **Proxy address**, click **Test proxy**, then **Save**.

## Keep it to yourself (optional)

In the worker's **Settings → Variables**, add `ALLOWED_ORIGINS` with your
Figure OS address, for example `https://cheekybabybear.github.io`. Requests
from anywhere else get turned away.

## Limits

- Sites with heavy logins or strict bot checks (some Google sign-ins, Discord,
  Netflix) may still refuse to work through any proxy.
- Cloudflare's free plan allows 100,000 requests a day, which is plenty for
  one person.
