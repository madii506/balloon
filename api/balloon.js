// BALLOON live data, straight from Solana. Read-only, no keys needed (set RPC_URL for a private RPC).
//   GET /api/balloon?a=stats&mint=<mint>&creator=<wallet>  -> supply, burned, engine wallet SOL, engine tx/min, price
//   GET /api/balloon?a=tape&creator=<wallet>               -> the engine's last transactions, classified
const RPC = process.env.RPC_URL || 'https://api.mainnet-beta.solana.com';
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TOTAL = 1e9; // every pump.fun coin starts with 1,000,000,000 tokens
const cache = new Map();

async function rpcBatch(calls) {
  const body = calls.map(([method, params], id) => ({ jsonrpc: '2.0', id, method, params }));
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('rpc ' + r.status);
  const out = await r.json();
  const arr = Array.isArray(out) ? out : [out];
  return calls.map((_, id) => {
    const hit = arr.find((x) => x.id === id);
    if (!hit || hit.error) return null;
    return hit.result;
  });
}
const rpc = async (method, params) => (await rpcBatch([[method, params]]))[0];

async function cached(key, ms, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ms) return hit.v;
  const v = await fn();
  cache.set(key, { t: Date.now(), v });
  return v;
}

async function dex(mint) {
  try {
    const r = await fetch('https://api.dexscreener.com/latest/dex/tokens/' + mint);
    if (!r.ok) return {};
    const j = await r.json();
    const p = (j.pairs || []).sort((a, b) => ((b.liquidity || {}).usd || 0) - ((a.liquidity || {}).usd || 0))[0];
    if (!p) return {};
    return { price: +p.priceUsd || null, mcap: p.marketCap || p.fdv || null, liq: (p.liquidity || {}).usd || null, vol24: (p.volume || {}).h24 || null, dex: p.dexId };
  } catch (e) { return {}; }
}

async function stats(mint, creator) {
  const now = Math.floor(Date.now() / 1000);
  const calls = [['getTokenSupply', [mint]]];
  if (creator) {
    calls.push(['getBalance', [creator]]);
    calls.push(['getSignaturesForAddress', [creator, { limit: 1000 }]]);
  }
  const [sup, bal, sigs] = await rpcBatch(calls);
  const supply = sup && sup.value ? +sup.value.uiAmountString : null;
  const out = {
    mint, creator: creator || null,
    supply, burned: supply != null ? Math.max(0, TOTAL - supply) : null,
    creatorSol: bal ? bal.value / 1e9 : null,
    engineTx: null, ts: now
  };
  if (Array.isArray(sigs)) {
    const ok = sigs.filter((s) => !s.err && s.blockTime);
    out.engineTx = {
      min: ok.filter((s) => s.blockTime >= now - 60).length,
      hour: ok.filter((s) => s.blockTime >= now - 3600).length,
      hourCapped: sigs.length >= 1000
    };
  }
  Object.assign(out, await dex(mint));
  return out;
}

function classify(tx, creator) {
  const logs = (tx.meta && tx.meta.logMessages) || [];
  const has = (s) => logs.some((l) => l.includes(s));
  const keys = tx.transaction.message.accountKeys.map((k) => (typeof k === 'string' ? k : k.pubkey));
  const idx = keys.indexOf(creator);
  const fee = (tx.meta.fee || 0) / 1e9;
  const delta = idx >= 0 ? (tx.meta.postBalances[idx] - tx.meta.preBalances[idx]) / 1e9 : 0;
  if (has('Instruction: CollectCreatorFee') || has('Instruction: CollectCoinCreatorFee')) return { kind: 'claim', sol: +(delta + fee).toFixed(6) };
  if (has('Instruction: Buy')) return { kind: 'buy', sol: +Math.max(0, -delta - fee).toFixed(6) };
  if (has('Instruction: BurnChecked') || has('Instruction: Burn')) {
    let amount = null;
    const all = [...tx.transaction.message.instructions, ...((tx.meta.innerInstructions || []).flatMap((x) => x.instructions))];
    for (const ix of all) {
      const p = ix.parsed;
      if (p && (p.type === 'burnChecked' || p.type === 'burn')) {
        amount = p.info.tokenAmount ? +p.info.tokenAmount.uiAmountString : null;
      }
    }
    return { kind: 'burn', amount };
  }
  return { kind: 'other' };
}

async function tape(creator) {
  const sigs = (await rpc('getSignaturesForAddress', [creator, { limit: 14 }])) || [];
  const list = sigs.filter((s) => !s.err).slice(0, 12);
  const txs = await rpcBatch(list.map((s) => ['getTransaction', [s.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }]]));
  return {
    items: list.map((s, i) => {
      const tx = txs[i];
      const c = tx ? classify(tx, creator) : { kind: 'other' };
      return { sig: s.signature, time: s.blockTime || null, ...c };
    })
  };
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  const u = new URL(req.url, 'http://local');
  const a = u.searchParams.get('a');
  const mint = u.searchParams.get('mint') || '';
  const creator = u.searchParams.get('creator') || '';
  try {
    if (a === 'stats') {
      if (!B58.test(mint)) { res.statusCode = 400; return res.end(JSON.stringify({ error: 'mint required' })); }
      const c = B58.test(creator) ? creator : '';
      const v = await cached('s:' + mint + c, 8000, () => stats(mint, c));
      res.setHeader('Cache-Control', 's-maxage=8, stale-while-revalidate=30');
      return res.end(JSON.stringify(v));
    }
    if (a === 'tape') {
      if (!B58.test(creator)) { res.statusCode = 400; return res.end(JSON.stringify({ error: 'creator required' })); }
      const v = await cached('t:' + creator, 12000, () => tape(creator));
      res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=30');
      return res.end(JSON.stringify(v));
    }
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'use a=stats or a=tape' }));
  } catch (e) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: String((e && e.message) || e) }));
  }
};
module.exports.classify = classify;
