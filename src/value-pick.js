export function peerValuation(stock, universe = []) {
  const per = stock?.valuation?.per;
  if (!Number.isFinite(per) || per <= 0) return null;
  const peers = universe
    .filter(
      s =>
        s.symbol !== stock.symbol &&
        s.sector === stock.sector &&
        s.currency === stock.currency &&
        Number.isFinite(s.valuation?.per) &&
        s.valuation.per > 0,
    )
    .map(s => s.valuation.per)
    .sort((a, b) => a - b);
  if (peers.length < 3) return null;
  const mid = Math.floor(peers.length / 2);
  const median = peers.length % 2 ? peers[mid] : (peers[mid - 1] + peers[mid]) / 2;
  return { per, median, gap: 1 - per / median, peers: peers.length };
}

export function valueRanking(universe = []) {
  const candidates = [];
  for (const stock of universe) {
    const info = peerValuation(stock, universe);
    if (info && info.gap > 0) candidates.push({ stock, median: info.median, gap: info.gap, peers: info.peers });
  }
  return candidates.sort((a, b) => b.gap - a.gap || a.stock.symbol.localeCompare(b.stock.symbol)).slice(0, 3);
}
