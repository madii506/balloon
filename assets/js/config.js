/* BALLOON config. Fill these in at launch; everything on the site switches on by itself.
   Leave a value empty and the site shows an honest "not yet" state for it. */
window.BALLOON = {
  ca: '',          // BALLOON mint address (pump.fun CA)
  creator: '',     // creator wallet = the engine wallet that buys and burns
  engineUrl: '',   // where the engine runs, e.g. https://balloon-engine.example.com (it serves GET /status)
  x: '',           // https://x.com/<handle>
  telegram: '',    // https://t.me/<channel>
  dex: ''          // optional chart override; default is dexscreener.com/solana/<ca>
};
