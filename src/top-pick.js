export const listingKey = stock => JSON.stringify([stock.exchange, stock.symbol]);

export function companyFor(stock, universe = []) {
  if (!stock.exchange || !stock.symbol) return stock;
  const matches = universe.filter(row => listingKey(row) === listingKey(stock));
  return matches.length === 1 ? {...matches[0], ...stock} : stock;
}

function rankBy(stocks, measure, method, format) {
  const sorted = stocks.map(stock => ({stock, score: measure(stock)}))
    .sort((a, b) => b.score - a.score);
  let rank = 0;
  return sorted.map(({stock, score}, index) => {
    if (!index || score !== sorted[index - 1].score) rank = index + 1;
    return {stock, rank, method, value: format(score)};
  }).filter(row => row.rank <= 3);
}

export function buyRanking(data) {
  if (data.ranked ?? true) {
    const scored = data.stocks.filter(stock => Number.isInteger(stock.score) && stock.score >= 0 && stock.score <= 100);
    if (scored.length) return rankBy(scored, s => s.score, "AI 점수", n => n + "점");
  }
  const candidates = (data.universe ?? data.stocks).filter(
    stock => stock.plan?.eligible === true && Number.isFinite(stock.plan.ratio)
  );
  return rankBy(candidates, s => s.plan.ratio, "조건부 매수 후보 손익비", n => n.toFixed(2) + "배");
}
