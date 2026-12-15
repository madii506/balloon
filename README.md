# BALLOON website

The altitude site: you scroll, the balloon climbs from 0 m to the Kármán line (100 km). The sky darkens, clouds fall past, stars come out, and the altimeter shows real standard-atmosphere pressure and temperature for every height. Eleven sections explain the engine with real numbers, and a live panel reads the chain once the coin exists.

## What's in here

| Path | What it is |
|---|---|
| `index.html` | the whole page; `<title>` is BALLOON |
| `assets/js/config.js` | **the only file you edit at launch** (CA, creator wallet, engine URL, X, Telegram) |
| `assets/js/main.js` | scroll world, altimeter, live polling, fuel calculator, heat gauge, tabs, share |
| `assets/js/balloon3d.js` | the live 3D voxel balloon (three.js, self-hosted in `assets/vendor`) |
| `assets/models/balloon.json` | the voxel model, the same one as the PFP and banner |
| `api/balloon.js` | read-only Vercel function: supply, burned, engine wallet, engine tx/min, price, tape |
| `assets/img/favicon-*.png` | transparent favicons (32/64/192/512) |

## Deploy (Vercel)

1. Make a new GitHub repo and upload everything in this folder: the root files first, then each folder with GitHub's "upload files".
2. On Vercel, import the repo with the default settings: no framework and no build command. `api/balloon.js` becomes a function by itself.
3. Optional but recommended: add an env var `RPC_URL` with a private Solana RPC (Helius free tier works). Without it the API uses the public RPC, which rate-limits.
4. After the domain is known, change both `og:image` / `twitter:image` tags in `index.html` to the absolute URL, e.g. `https://your-domain/assets/img/og.jpg`. X needs an absolute link for the card.

## Launch day

Fill in `assets/js/config.js` and push it:

```js
window.BALLOON = {
  ca: '<BALLOON mint>',
  creator: '<creator wallet = engine wallet>',
  engineUrl: 'https://<where the engine runs>',   // must be https
  x: 'https://x.com/<handle>',
  telegram: 'https://t.me/<channel>',
  dex: ''
};
```

The buy, chart, X and Telegram buttons, the CA pill, the engine status chip, the supply meter, the live tiles and the tape all switch on by themselves. Before that, every live field reads "—" and every button explains what's coming. Nothing is filled in by hand.

## Facts used on the page

- Fees: pump.fun fee page, last updated 7 December 2026 (bonding curve creator 0.30% of a 1.25% total; PumpSwap creator fee 0.30% / 0.95% / … / 0.05% by market cap).
- Graduation rate: the DEXTools 2026 headline, 0.26%.
- Altitude facts: US Standard Atmosphere 1976 (pressure and temperature), the 53.0 km uncrewed balloon record (2002), the ~41.4 km skydive record (2014), the Kármán line at 100 km.
