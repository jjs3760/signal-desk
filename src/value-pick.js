export function valueRanking(universe = []) {
  const valid = universe.filter(s => Number.isFinite(s.valuation?.per) && s.valuation.per > 0);
  const candidates = [];
  for (const stock of valid) {
    const peers = valid.filter(s => s.sector === stock.sector && s.currency === stock.currency && s.symbol !== stock.symbol)
      .map(s => s.valuation.per).sort((a, b) => a - b);
    if (peers.length < 3) continue;
    const mid = Math.floor(peers.length / 2);
    const median = peers.length % 2 ? peers[mid] : (peers[mid - 1] + peers[mid]) / 2;
    const gap = 1 - stock.valuation.per / median;
    if (gap > 0) candidates.push({stock, median, gap, peers: peers.length});
  }
  return candidates.sort((a, b) => b.gap - a.gap || a.stock.symbol.localeCompare(b.stock.symbol)).slice(0, 3);
}
