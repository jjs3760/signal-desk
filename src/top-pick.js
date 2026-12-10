const composite = stock => stock.composite?.total;

export function marketReport(data, currency) {
  const matches = s => (s.currency ?? (/\.(KS|KQ)$/.test(s.symbol) ? "KRW" : "USD")) === currency;
  const stocks = data.stocks.filter(matches);
  return {...data, stocks, universe: data.universe?.filter(matches),
    ranked: (data.ranked ?? true) && stocks.some(s => Number.isFinite(s.score))};
}

export function dailyThree(report) {
  const ranked = buyRanking(report);
  const chosen = new Set(ranked.map(row => row.stock.symbol));
  const watch = (report.universe ?? report.stocks)
    .filter(s => !chosen.has(s.symbol) && Number.isFinite(s.price) &&
      (Number.isFinite(composite(s)) || Number.isFinite(s.plan?.ratio)))
    .sort((a, b) => (composite(b) ?? -1) - (composite(a) ?? -1) ||
      (b.plan?.ratio ?? 0) - (a.plan?.ratio ?? 0) || a.symbol.localeCompare(b.symbol))
    .slice(0, 3 - ranked.length)
    .map(stock => Number.isFinite(composite(stock))
      ? {stock, method: "관심 후보 · 종합 점수", value: `${composite(stock).toFixed(1)}점`}
      : {stock, method: "관심 후보 · 손익비", value: `${stock.plan.ratio.toFixed(2)}배`});
  return [...ranked, ...watch];
}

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

function currencyOf(stock) {
  return stock.currency ?? (/\.(KS|KQ)$/.test(stock.symbol) ? "KRW" : "USD");
}

function mergeCatalog(data) {
  const map = new Map();
  for (const stock of data.universe ?? []) map.set(stock.symbol, stock);
  for (const stock of data.stocks ?? []) map.set(stock.symbol, {...map.get(stock.symbol), ...stock});
  return [...map.values()].map(stock => ({...stock, currency: currencyOf(stock)}));
}

function overallEntry(stock, {useAi}) {
  const ai = useAi && Number.isFinite(stock.score) ? stock.score : null;
  const comp = Number.isFinite(composite(stock)) ? composite(stock) : null;
  if (ai != null && comp != null) {
    return {
      stock,
      score: Math.round(((ai + comp) / 2) * 10) / 10,
      ai,
      composite: comp,
      basis: "AI 점수(50%) + 6대 지표 종합 점수(50%)",
      basisShort: "AI · 종합 통합",
      unit: "점",
    };
  }
  if (ai != null) {
    return {
      stock,
      score: ai,
      ai,
      composite: null,
      basis: "AI 점수 기준 (세부 종합 점수 미포함)",
      basisShort: "AI 점수",
      unit: "점",
    };
  }
  if (comp != null) {
    return {
      stock,
      score: Math.round(comp * 10) / 10,
      ai: null,
      composite: comp,
      basis: stock.plan?.eligible ? "조건부 매수 후보 · 6대 지표 종합 점수" : "전체 후보 · 6대 지표 종합 점수",
      basisShort: "종합 점수",
      unit: "점",
    };
  }
  if (Number.isFinite(stock.plan?.ratio)) {
    return {
      stock,
      score: Math.round(stock.plan.ratio * 100) / 100,
      ai: null,
      composite: null,
      basis: "손익비 기준",
      basisShort: "손익비",
      unit: "배",
    };
  }
  return null;
}

/**
 * Pick today's single highest-scoring stock across both KR and US markets,
 * combining AI evaluation and quantitative composite scores transparently.
 */
export function overallRanking(data) {
  const all = mergeCatalog(data).filter(s => Number.isFinite(s.price));
  const hasAi = (data.ranked ?? true) && all.some(s => Number.isFinite(s.score));
  const aiPool = hasAi ? all.filter(s => Number.isFinite(s.score)) : [];
  const eligiblePool = all.filter(s => s.plan?.eligible === true);

  let pool, tier, tierLabel;
  if (aiPool.length) {
    pool = aiPool;
    tier = "ai";
    tierLabel = "매수 조건 통과 + AI 추천 후보 통합 평가";
  } else if (eligiblePool.length) {
    pool = eligiblePool;
    tier = "eligible";
    tierLabel = "조건부 매수 통과 후보 종합 점수 평가";
  } else {
    pool = all;
    tier = "watch";
    tierLabel = "전체 검증 후보 종합 점수 평가 (조건부 매수 후보 없음)";
  }

  const entries = pool
    .map(stock => overallEntry(stock, {useAi: tier === "ai"}))
    .filter(Boolean)
    .sort((a, b) =>
      b.score - a.score ||
      (b.composite ?? -1) - (a.composite ?? -1) ||
      (b.ai ?? -1) - (a.ai ?? -1) ||
      (b.stock.plan?.ratio ?? -1) - (a.stock.plan?.ratio ?? -1) ||
      a.stock.symbol.localeCompare(b.stock.symbol),
    );

  const byMarket = {};
  for (const code of ["KRW", "USD"]) {
    byMarket[code] = entries.find(entry => entry.stock.currency === code) ?? null;
  }
  return {
    winner: entries[0] ?? null,
    entries,
    byMarket,
    tier,
    tierLabel,
    totalCount: all.length,
    eligibleCount: eligiblePool.length,
    universe: all,
  };
}
