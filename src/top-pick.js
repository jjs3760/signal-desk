const composite = stock => stock.composite?.total;

export function buyRanking(data) {
  if (data.ranked ?? true) {
    const scored = data.stocks.filter(stock => Number.isFinite(stock.score))
      .sort((a, b) => b.score - a.score);
    if (scored.length) return scored.slice(0, 3).map(stock => ({stock, method: "AI 점수", value: `${stock.score}점`}));
  }
  const candidates = (data.universe ?? data.stocks).filter(
    stock => stock.plan?.eligible === true && Number.isFinite(stock.plan.ratio)
  );
  const scored = candidates.some(stock => Number.isFinite(composite(stock)));
  candidates.sort((a, b) => scored
    ? (composite(b) ?? -1) - (composite(a) ?? -1) || b.plan.ratio - a.plan.ratio || a.symbol.localeCompare(b.symbol)
    : b.plan.ratio - a.plan.ratio || a.symbol.localeCompare(b.symbol));
  return candidates.slice(0, 3).map(stock => scored && Number.isFinite(composite(stock))
    ? {stock, method: "종합 점수(조건부 매수 후보)", value: `${composite(stock).toFixed(1)}점`}
    : {stock, method: "조건부 매수 후보 손익비", value: `${stock.plan.ratio.toFixed(2)}배`});
}
