"""Quantitative metrics and a transparent composite score for each candidate.

The weights and thresholds below are analyst assumptions. They have not been
back-tested, so the score ranks candidates against each other; it is not a forecast.
"""
import math
import re
from statistics import median

import pandas as pd

WEIGHTS = dict(trend=0.25, momentum=0.20, flow=0.10, risk=0.15, reward=0.10, valuation=0.20)
LABELS = dict(trend="추세", momentum="모멘텀", flow="거래·수급", risk="변동성 안정", reward="손익비", valuation="밸류에이션")


def clean(value, digits=2):
    try:
        value = float(value)
    except (TypeError, ValueError):
        return None
    return round(value, digits) if math.isfinite(value) else None


def technical_metrics(frame):
    """Metrics from about a year of completed daily bars (Open/High/Low/Close/Volume)."""
    close, high, low, volume = frame.Close, frame.High, frame.Low, frame.Volume
    n, last = len(close), float(close.iloc[-1])
    ma20, ma60 = close.rolling(20).mean(), close.rolling(60).mean()
    std20 = float(close.rolling(20).std(ddof=0).iloc[-1])
    ema = lambda k: close.ewm(span=k, adjust=False).mean()
    macd = ema(12) - ema(26)
    previous = close.shift()
    true_range = pd.concat([high - low, (high - previous).abs(), (low - previous).abs()], axis=1).max(axis=1)
    atr = true_range.iloc[1:].ewm(alpha=1/14, adjust=False).mean().iloc[-1]
    daily = close.pct_change().dropna()
    window = close.tail(60)
    top, bottom = float(high.max()), float(low.min())
    recent = frame.tail(20)
    up_days = (close.diff() > 0).tail(20)
    flow_total = float(recent.Volume.sum())
    prior_volume = float(volume.iloc[-21:-1].mean()) if n > 21 else 0.0
    low14, high14 = float(low.tail(14).min()), float(high.tail(14).max())
    result = dict(
        ret20=100 * (last / close.iloc[-21] - 1) if n > 21 else None,
        ret60=100 * (last / close.iloc[-61] - 1) if n > 61 else None,
        ret120=100 * (last / close.iloc[-121] - 1) if n > 121 else None,
        distMa20=100 * (last / ma20.iloc[-1] - 1),
        distMa60=100 * (last / ma60.iloc[-1] - 1),
        slopeMa20=100 * (ma20.iloc[-1] / ma20.iloc[-6] - 1) if n >= 26 else None,
        macdHist=macd.iloc[-1] - macd.ewm(span=9, adjust=False).mean().iloc[-1],
        percentB=100 * (last - (ma20.iloc[-1] - 2 * std20)) / (4 * std20) if std20 else 50,
        bandwidth=100 * 4 * std20 / ma20.iloc[-1],
        stochK=100 * (last - low14) / (high14 - low14) if high14 > low14 else 50,
        high52=top, low52=bottom,
        fromHigh52=100 * (last / top - 1),
        rangePos52=100 * (last - bottom) / (top - bottom) if top > bottom else 50,
        atrPct=100 * atr / last,
        volatility20=100 * float(daily.tail(20).std()) * math.sqrt(252),
        drawdown60=100 * float((window / window.cummax() - 1).min()),
        volumeRatio=float(volume.iloc[-1]) / prior_volume if prior_volume > 0 else None,
        upVolumeShare=100 * float(recent.Volume[up_days].sum()) / flow_total if flow_total > 0 else None,
    )
    return {key: clean(value) for key, value in result.items()}


def number(text):
    """Parse Naver display values such as '6.00배', '2.94%' or '31,809원'."""
    match = re.search(r"-?\d[\d,]*\.?\d*", str(text or ""))
    return clean(match.group().replace(",", ""), 4) if match else None


def fundamental_metrics(infos):
    by_code = {info.get("code"): info.get("value") for info in infos or []}
    per, pbr, eps, bps = (number(by_code.get(k)) for k in ("per", "pbr", "eps", "bps"))
    return dict(per=per if per and per > 0 else None, pbr=pbr if pbr and pbr > 0 else None,
                eps=eps, bps=bps, roe=clean(100 * eps / bps) if eps is not None and bps and bps > 0 else None,
                forwardPer=number(by_code.get("cnsPer")), dividendYield=number(by_code.get("dividendYieldRatio")),
                foreignRate=number(by_code.get("foreignRate")), marketCap=by_code.get("marketValue"))


def lin(value, worst, best):
    """Map value to 0..1, where `best` scores 1 and `worst` scores 0."""
    if value is None:
        return None
    return max(0.0, min(1.0, (value - worst) / (best - worst)))


def band(value, ideal, acceptable):
    if value is None:
        return None
    return 1.0 if ideal[0] <= value <= ideal[1] else 0.5 if acceptable[0] <= value <= acceptable[1] else 0.0


def weighted(parts):
    """Average (score, weight) pairs, skipping parts whose score is unavailable."""
    parts = [(s, w) for s, w in parts if s is not None]
    total = sum(w for _, w in parts)
    return 100 * sum(s * w for s, w in parts) / total if total else None


def peer_medians(universe):
    groups = {}
    for stock in universe:
        valuation = stock.get("valuation") or {}
        for key in ("per", "pbr"):
            if valuation.get(key):
                groups.setdefault((stock["sector"], stock["currency"], key), []).append((stock["symbol"], valuation[key]))
    return groups


def attach_scores(universe):
    """Attach `composite` (0-100 total, per-factor scores, readable highlights) to each stock."""
    groups = peer_medians(universe)
    for stock in universe:
        tech, plan = stock.get("metrics"), stock.get("plan")
        if not tech or not plan:
            continue
        ind, valuation = stock["indicators"], stock.get("valuation") or {}
        close = stock["price"]
        notes = []

        def peer(key):
            values = [v for sym, v in groups.get((stock["sector"], stock["currency"], key), []) if sym != stock["symbol"]]
            return median(values) if len(values) >= 3 and valuation.get(key) else None

        per_mid, pbr_mid = peer("per"), peer("pbr")
        per_gap = valuation["per"] / per_mid if per_mid else None
        pbr_gap = valuation["pbr"] / pbr_mid if pbr_mid else None
        if per_gap is not None:
            notes.append(f"PER {valuation['per']:.1f}배는 업종 중앙값 {per_mid:.1f}배의 {per_gap * 100:.0f}%")
        if valuation.get("roe") is not None:
            notes.append(f"ROE(EPS/BPS) {valuation['roe']:.1f}%")
        flags = lambda *pairs: [float(ok) for ok in pairs]
        trend_hits = flags(close >= ind["ma20"], ind["ma20"] >= ind["ma60"],
                           (tech["slopeMa20"] or 0) > 0, (tech["rangePos52"] or 0) >= 50,
                           (tech["fromHigh52"] or -100) > -20)
        factors = dict(
            trend=weighted(zip(trend_hits, (25, 25, 20, 15, 15))),
            momentum=weighted([(float((tech["macdHist"] or 0) > 0), 30), (float((tech["ret20"] or 0) > 0), 15),
                               (float((tech["ret60"] or 0) > 0), 15) if tech["ret60"] is not None else (None, 15),
                               (band(ind["rsi"], (45, 65), (35, 75)), 40)]),
            flow=weighted([(lin(tech["volumeRatio"], 0.5, 2.0), 60), (lin(tech["upVolumeShare"], 35, 65), 40)]),
            risk=weighted([(lin(tech["atrPct"], 6, 2), 50), (lin(tech["volatility20"], 70, 25), 30),
                           (lin(tech["drawdown60"], -30, -10), 20)]),
            reward=100 * lin(plan.get("ratio"), 0.5, 3.0) if plan.get("ratio") is not None else None,
            valuation=weighted([(lin(per_gap, 1.5, 0.5), 35), (lin(pbr_gap, 1.5, 0.5), 20),
                                (lin(valuation.get("roe"), 0, 20), 30), (lin(valuation.get("dividendYield"), 0, 4), 15)]),
        )
        factors = {k: clean(v, 1) for k, v in factors.items()}
        total = weighted((factors[k] / 100 if factors[k] is not None else None, WEIGHTS[k]) for k in WEIGHTS)
        coverage = sum(WEIGHTS[k] for k, v in factors.items() if v is not None)
        stock["composite"] = dict(total=clean(total, 1), factors=factors, coverage=clean(coverage, 2),
                                  notes=notes, version=1)
