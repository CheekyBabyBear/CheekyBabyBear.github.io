# Figure Web proxy

Figure Web (the browser app in Figure OS) can only show a website directly if
that site allows being shown inside another page. Most big sites (Google,
YouTube, Reddit, Roblox, GitHub…) don't. This small Cloudflare Worker loads
those sites for Figure Web so they show up.

## Host it (free, about 5 minutes)

1. Sign in at <https://dash.cloudflare.com> (a free account is enough).
2. Open **Workers & Pages** → **Create** → **Create Worker**, give it a name
   (for example `figure-proxy`) and click **Deploy**.
3. Click **Edit code**, delete everything, paste the contents of
   [`figure-proxy.js`](figure-proxy.js), and click **Deploy** again.
4. Copy the worker's address, like `https://figure-proxy.<you>.workers.dev`.
5. In Figure OS, open **Figure Web** → **⋮** → **Settings**, paste the address
   into **Proxy address**, click **Test proxy**, then **Save**.

## Keep it to yourself (optional)

In the worker's **Settings → Variables**, add `ALLOWED_ORIGINS` with your
Figure OS address, for example `https://cheekybabybear.github.io`. Requests
from anywhere else get turned away.

## Limits

- Sites with heavy logins or strict bot checks (some Google sign-ins, Discord,
  Netflix) may still refuse to work through any proxy.
- Cloudflare's free plan allows 100,000 requests a day, which is plenty for
  one person.
