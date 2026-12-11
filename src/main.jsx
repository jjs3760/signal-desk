import PushSettings from "./PushSettings.jsx";
import React, { useEffect, useRef, useState } from "react";
import { buyRanking, dailyThree, marketReport, overallRanking } from "./top-pick.js";
import { peerValuation, valueRanking } from "./value-pick.js";
import {
  FACTOR_HELP,
  GUIDE,
  MARKET_HELP,
  METRIC_HELP,
  TECH_HELP,
  easySummary,
  planHelp,
  sentimentHelp,
} from "./explain.js";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import {
  Activity,
  AudioLines,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  CircleHelp,
  Gauge,
  LayoutDashboard,
  Newspaper,
  Sun,
  Moon,
  Menu,
  X,
  PanelsTopLeft,
  ShieldCheck,
  Sparkles,
  Trophy,
} from "lucide-react";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./style.css";

const fmt = (n, digits = 2) =>
  Number(n).toLocaleString("ko-KR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
const price = (n, currency) =>
  currency === "KRW" ? fmt(n, 0) + "원" : "$" + fmt(n);
function directionClass(value) {
  if (value > 0) return "up";
  if (value < 0) return "down";
  return "flat";
}
function Change({ value }) {
  return (
    <span className={"change " + directionClass(value)}>
      {value > 0 ? "▴ +" : value < 0 ? "▾ " : ""}
      {fmt(value)}%
    </span>
  );
}
function chartIndex(event, plotWidth, length) {
  const svg = event.currentTarget;
  const matrix = svg.getScreenCTM();
  if (!matrix) return null;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  return Math.max(0, Math.min(length - 1, Math.floor(point.x * length / plotWidth)));
}
function Spark({ bars, change, id }) {
  const [active, setActive] = useState(null);
  const rows = bars.slice(-32);
  const values = rows.map((b) => b.close),
    min = Math.min(...values),
    span = Math.max(...values) - min || 1;
  const d = values
    .map(
      (v, i) =>
        (i ? "L" : "M") +
        (i * 200) / Math.max(1, values.length - 1) +
        " " +
        (42 - (36 * (v - min)) / span),
    )
    .join(" ");
  const color = "currentColor";
  return (
    <div className="sparkWrap">
    <svg onPointerMove={e => setActive(chartIndex(e, 200, rows.length))} onPointerDown={e => setActive(chartIndex(e, 200, rows.length))} onPointerLeave={e => { if(e.pointerType === "mouse") setActive(null); }}
      className={"spark " + directionClass(change)}
      viewBox="0 0 200 50"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".25" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={d + " L200 50 L0 50Z"} fill={"url(#" + id + ")"} />
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        vectorEffect="non-scaling-stroke"
      />
      {rows[active] && <circle cx={active * 200 / Math.max(1, rows.length - 1)} cy={42 - 36 * (values[active] - min) / span} r="3" fill="currentColor"/>}
    </svg>
    {rows[active] && <output className="sparkValue">{rows[active].date} · {fmt(rows[active].close)}</output>}
    </div>
  );
}
function Sentiment({ score }) {
  return (
    <div className="panel gauge">
      <div className="small">
        <Gauge size={16} /> 시장 심리 지수{" "}
        <span
          title="4개 지수의 RSI(14) 단순 평균"
          aria-label="4개 지수의 RSI 평균"
        >
          <CircleHelp size={14} />
        </span>
      </div>
      <svg viewBox="0 0 160 78" aria-hidden="true">
        <path
          d="M17 72 A63 63 0 0 1 143 72"
          pathLength="100"
          stroke="var(--border)"
        />
        <path
          d="M17 72 A63 63 0 0 1 143 72"
          pathLength="100"
          stroke="var(--accent)"
          strokeDasharray={score + " 100"}
        />
      </svg>
      <strong>
        {score}
        <small> / 100</small>
      </strong>
      <label>{score >= 60 ? "낙관" : score < 40 ? "비관" : "중립"}</label>
      <p className="gaugeExplain">{sentimentHelp(score)}</p>
    </div>
  );
}
function Logo({ symbol, name }) {
  const id = symbol.split(".")[0];
  let hue = 0;
  for (const ch of id) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return (
    <span aria-hidden="true" className={"stocklogo s" + id} style={{ "--h": hue }}>
      {id === "NVDA" ? (
        <svg
          viewBox="0 0 48 36"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        >
          <path d="M4 18Q20 0 40 12V7H24V3h20v27H24v-5Q12 27 4 18Z" />
          <path d="M12 18q12-13 22-1-9 11-18 2 6-7 12-2" />
        </svg>
      ) : id === "005930" ? (
        <i>SAMSUNG</i>
      ) : id === "MSFT" ? (
        <b className="ms">
          <i />
          <i />
          <i />
          <i />
        </b>
      ) : (
        /^\d/.test(id) && name ? name.slice(0, 1) : id.slice(0, 2)
      )}
    </span>
  );
}
const PERIODS = [20, 30, 60];
function CandleChart({ bars, count, currency }) {
  const [active, setActive] = useState(null);
  const [periods, setPeriods] = useState([20, 60]);
  const rows = bars.slice(-count);
  const series = Object.fromEntries(PERIODS.map(period => [period, rows.map((bar, i) => {
    if (Number.isFinite(bar[`ma${period}`])) return bar[`ma${period}`];
    const end = bars.length - rows.length + i + 1;
    if (end < period) return null;
    return bars.slice(end - period, end).reduce((total, row) => total + row.close, 0) / period;
  })]));
  const averages = periods.flatMap(period => series[period].filter(Number.isFinite));
  const lo = Math.min(...rows.map(b => b.low), ...averages);
  const hi = Math.max(...rows.map(b => b.high), ...averages);
  const y = v => hi === lo ? 60 : 112 - 104 * (v - lo) / (hi - lo);
  const step = 550 / rows.length;
  const index = Math.min(active ?? rows.length - 1, rows.length - 1);
  const bar = rows[index];
  const x = (index + 0.5) * step;
  function inspect(e) { setActive(chartIndex(e, 550, rows.length)); }
  return <div className="chartInspect">
    <div className="maControls" role="group" aria-label="이동평균선">
      <b>이동평균</b>{PERIODS.map(period => <button key={period} className={`ma${period}`}
        aria-pressed={periods.includes(period)} onClick={() => setPeriods(previous => previous.includes(period)
          ? previous.filter(p => p !== period) : [...previous, period])}>{period}일선</button>)}
    </div>
    <div className="chartReadout">
      <b>{bar.date}</b>{[["시가",bar.open],["고가",bar.high],["저가",bar.low],["종가",bar.close]].map(([label,v]) =>
        <span key={label}>{label} <strong>{price(v,currency)}</strong></span>)}
      <span>거래량 {fmt(bar.volume,0)}주</span>
      {PERIODS.filter(p => periods.includes(p)).map(p => <span key={p} className={`ma${p}`}>{p}일선 {series[p][index] == null ? "자료 부족" : price(series[p][index],currency)}</span>)}
    </div>
    <svg className="candles" viewBox="0 0 610 141"
      role="slider" tabIndex={0} aria-label="일봉 거래일" aria-valuemin={1} aria-valuemax={rows.length}
      aria-valuenow={index + 1} aria-valuetext={bar.date + " 종가 " + price(bar.close,currency)}
      onKeyDown={e => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          setActive(Math.max(0, Math.min(rows.length - 1, index + (e.key === "ArrowLeft" ? -1 : 1))));
        }
      }}
      onPointerDown={inspect} onPointerMove={inspect} onPointerCancel={() => setActive(null)}
      onPointerLeave={e => { if (e.pointerType === "mouse") setActive(null); }}>
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <line
            x2="550"
            y1={8 + (i * 104) / 3}
            y2={8 + (i * 104) / 3}
            stroke="var(--border)"
            strokeDasharray="3 4"
          />
          <text x="557" y={12 + (i * 104) / 3}>
            {fmt(hi - ((hi - lo) * i) / 3, hi > 999 ? 0 : 2)}
          </text>
        </g>
      ))}
      {rows.map((b, i) => {
        const x = (i + 0.5) * step;
        return (
          <g key={b.date} className={directionClass(b.close - b.open)} fill="currentColor" stroke="currentColor">
            <title>
              {b.date} · O {b.open} H {b.high} L {b.low} C {b.close} V{" "}
              {b.volume}
            </title>
            <line x1={x} x2={x} y1={y(b.high)} y2={y(b.low)} />
            <rect
              x={x - step * 0.28}
              y={Math.min(y(b.open), y(b.close))}
              width={step * 0.56}
              height={Math.max(1, Math.abs(y(b.open) - y(b.close)))}
            />
          </g>
        );
      })}
      {periods.map(p => {
        const points = series[p].flatMap((v,i) => v == null ? [] : [`${(i+0.5)*step},${y(v)}`]);
        return <polyline key={p} className={`ma${p}`} points={points.join(" ")} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>;
      })}
      {active != null && <g pointerEvents="none" stroke="var(--ink)">
        <line x1={x} x2={x} y1="5" y2="115" strokeDasharray="3 3"/>
        <line x1="0" x2="550" y1={y(bar.close)} y2={y(bar.close)} strokeDasharray="3 3" opacity=".45"/>
        <circle cx={x} cy={y(bar.close)} r="3" fill="var(--panel)"/>
        <g transform={`translate(${x < 275 ? x + 5 : x - 163},${y(bar.close) < 35 ? y(bar.close) + 5 : y(bar.close) - 24})`}>
          <rect width="158" height="20" rx="4" fill="var(--panel)" stroke="var(--border)"/>
          <text x="79" y="14" textAnchor="middle" stroke="none" style={{fill:"var(--ink)",fontSize:12}}>{bar.date} · {price(bar.close,currency)}</text>
        </g>
      </g>}
      <text y="137">{rows[0].date}</text>
      <text x="550" y="137" textAnchor="end">
        {rows.at(-1).date}
      </text>
    </svg></div>;
}
function TradeReport({ stock }) {
  const plan = stock.plan;
  const summary = easySummary(stock);
  const glossary = planHelp(stock);
  if (!plan) return <p>이전 리포트입니다. 다음 시세 수집 후 가격별 산출 근거가 표시됩니다.</p>;
  const levels = [
    ["매수가", plan.entry, "최근 한 달 평균선(20일선) 근처"],
    ["손절가", plan.stop, "손해를 줄이는 기준 (하루 변동폭 × 1.5 아래)"],
    ["매도가", plan.sell, "최근 한 달 중 가장 높았던 가격"],
  ];
  return <>
    <small>{plan.date || stock.bars.at(-1).date} 종가 기준 · 다음 거래일 시나리오</small>
    <h3>{plan.eligible ? "조건부 매수 검토" : "관망 (지켜보기)"}</h3>
    {summary.length > 0 && <div className="easyBox">
      <b>쉽게 한눈에 보기</b>
      <ul>{summary.map(line => <li key={line}>{line}</li>)}</ul>
    </div>}
    <b>{plan.eligible ? "추천 이유" : "관망 이유"}</b>
    <p>{plan.reason}</p>
    {plan.entry != null && <>
      <div className="tradeLevels">{levels.map(([label, value, basis]) =>
        <div key={label}><small>{plan.eligible ? "추천" : "참고"} {label}</small>
          <strong>{price(value, stock.currency)}</strong><small>{basis}</small></div>
      )}</div>
      <p>하루 평균 변동폭(14일 ATR) {price(plan.atr, stock.currency)} · 손익비 {fmt(plan.ratio)}배</p>
      <ul>{plan.evidence.map(line => <li key={line}>{line}</li>)}</ul>
      {glossary && <details className="helpToggle">
        <summary><CircleHelp size={14} /> 매수가·손절가·매도가·손익비가 무슨 뜻인가요?</summary>
        <ul>
          <li>{glossary.entry}</li>
          <li>{glossary.stop}</li>
          <li>{glossary.sell}</li>
          <li>{glossary.ratio}</li>
        </ul>
      </details>}
      <p>{plan.eligible ? "매수가 부근에서 지지를 확인하는 조건입니다. 가격이 도달하지 않으면 진입을 보류합니다." : "위 가격은 관망 사유를 점검하기 위한 참고 시나리오입니다."} 시초가 갭과 거래 비용에 따라 실제 손익은 달라질 수 있습니다.</p>
    </>}
    {stock.reason && <p><b>선정 의견</b> {stock.reason}</p>}
    {stock.risk && <p><b>위험 요인</b> {stock.risk}</p>}
    {stock.sourceUrl && <a href={stock.sourceUrl} target="_blank" rel="noreferrer">네이버증권 기준 시세</a>}
  </>;
}
function pct(v, digits = 1) {
  return v == null ? "-" : `${v > 0 ? "+" : ""}${fmt(v, digits)}%`;
}
const plain = (v, suffix = "", digits = 2) => (v == null ? "-" : fmt(v, digits) + suffix);
const FACTORS = {trend: "추세", momentum: "모멘텀", flow: "거래·수급", risk: "변동성 안정", reward: "손익비", valuation: "밸류에이션"};
function KeyMetrics({ stock }) {
  const m = stock.metrics, f = stock.valuation, c = stock.composite;
  const [showHelp, setShowHelp] = useState(false);
  if (!m) return <p>이 리포트에는 세부 수치가 없습니다. 다음 시세 수집 후 표시됩니다.</p>;
  const groups = [
    ["수익률", [["ret20", m.ret20, pct(m.ret20)], ["ret60", m.ret60, pct(m.ret60)], ["ret120", m.ret120, pct(m.ret120)]]],
    ["추세·위치", [["distMa20", m.distMa20, pct(m.distMa20)], ["distMa60", m.distMa60, pct(m.distMa60)], ["slopeMa20", m.slopeMa20, pct(m.slopeMa20)],
      ["fromHigh52", m.fromHigh52, pct(m.fromHigh52)], ["rangePos52", m.rangePos52, plain(m.rangePos52, "%", 0)]]],
    ["모멘텀", [["macdHist", m.macdHist, plain(m.macdHist)], ["percentB", m.percentB, plain(m.percentB, "%", 0)], ["stochK", m.stochK, plain(m.stochK, "", 0)], ["bandwidth", m.bandwidth, plain(m.bandwidth, "%")]]],
    ["변동성·수급", [["atrPct", m.atrPct, plain(m.atrPct, "%")], ["volatility20", m.volatility20, plain(m.volatility20, "%")], ["drawdown60", m.drawdown60, pct(m.drawdown60)],
      ["volumeRatio", m.volumeRatio, plain(m.volumeRatio, "배")], ["upVolumeShare", m.upVolumeShare, plain(m.upVolumeShare, "%", 0)]]],
  ];
  if (f) groups.push(["밸류에이션·재무", [["per", f.per, plain(f.per, "배")], ["forwardPer", f.forwardPer, plain(f.forwardPer, "배")], ["pbr", f.pbr, plain(f.pbr, "배")],
    ["roe", f.roe, plain(f.roe, "%", 1)], ["dividendYield", f.dividendYield, plain(f.dividendYield, "%")], ["marketCap", f.marketCap, f.marketCap ?? "-"], ["foreignRate", f.foreignRate, plain(f.foreignRate, "%")]]]);
  return <>
    {c && <div className="composite">
      <div className="compositeTotal"><small>종합 점수</small><strong>{c.total == null ? "-" : fmt(c.total, 1)}</strong><small>/ 100</small></div>
      <div className="factorBars">{Object.entries(FACTORS).map(([key, label]) => <div key={key} title={FACTOR_HELP[key]?.[1]}>
        <span>{label}</span>
        <meter min="0" max="100" value={c.factors[key] ?? 0} aria-label={label} />
        <b>{c.factors[key] == null ? "자료 없음" : fmt(c.factors[key], 0)}</b></div>)}</div>
      {c.notes?.length > 0 && <p className="muted">{c.notes.join(" · ")}</p>}
    </div>}
    <div className="helpBar">
      <small>각 숫자 아래에 쉬운 한 줄 설명이 붙어 있어요.</small>
      <button type="button" className="helpChip" aria-pressed={showHelp} onClick={() => setShowHelp(v => !v)}>
        <CircleHelp size={14} /> {showHelp ? "용어 뜻 접기" : "용어 뜻 모두 보기"}
      </button>
    </div>
    {showHelp && c && <div className="easyBox">
      <b>종합 점수 6가지 항목 뜻</b>
      <ul>{Object.entries(FACTOR_HELP).map(([key, [name, desc]]) => <li key={key}><b>{name}</b>: {desc}</li>)}</ul>
    </div>}
    {groups.map(([title, rows]) => <section className="metricGroup" key={title}><b>{title}</b>
      <div className="metrics metricCards">{rows.map(([key, raw, display]) => {
        const info = METRIC_HELP[key];
        const reading = raw != null && info?.read ? info.read(raw) : null;
        return <div key={key}>
          <small>{info?.label ?? key}</small>
          <b>{display}</b>
          {reading && <p className="metricRead">{reading}</p>}
          {showHelp && info?.help && <p className="metricDesc">{info.help}</p>}
        </div>;
      })}</div></section>)}
    <small>종합 점수는 추세 25%·모멘텀 20%·밸류에이션 20%·변동성 15%·거래 10%·손익비 10% 가중 평균이며 백테스트로 검증하지 않은 상대 비교용 기준입니다. 자료가 없는 요소는 제외하고 재정규화합니다.</small>
  </>;
}
function Detail({ s, id = "detail" }) {
  const [count, setCount] = useState(20),
    [tab, setTab] = useState("분석 리포트"),
    [showTechHelp, setShowTechHelp] = useState(false);
  const ind = s.indicators;
  return (
    <section className="detail panel" id={id}>
      <div className="detailTop">
        <h2>
          <Activity /> 종목 상세 분석 <span className="muted"><NewsOutlook stock={s}/>{s.name}</span>
        </h2>
        <div className="segments">
          {["분석 리포트", "핵심 수치", "기술 지표"].map((t) => (
            <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="detailGrid">
        <div>
          <div className="chartHead">
            <b>
              {s.symbol} <small>일봉</small>
            </b>
            <div className="segments">
              {[20, 60, 90].map((n) => (
                <button
                  key={n}
                  aria-pressed={n === count}
                  onClick={() => setCount(n)}
                >
                  {n}일
                </button>
              ))}
            </div>
          </div>
          <CandleChart bars={s.bars} count={count} currency={s.currency} />
          {s.intraday && <p>장중 조회가 <b>{price(s.intraday.price, s.currency)}</b> · {new Date(s.intraday.observedAt).toLocaleTimeString("ko-KR", {timeZone:"Asia/Seoul"})} KST 조회</p>}
          <p className="chartLegend">
            <span className="up">■ 빨간 막대</span>: 시작가보다 올라서 마감 · <span className="down">■ 파란 막대</span>: 내려서 마감 · 위아래 선: 그날 최고가~최저가
          </p>
        </div>
        <div className="report">
          {tab === "핵심 수치" ? (
            <KeyMetrics stock={s} />
          ) : tab === "기술 지표" ? (
            <>
              <div className="helpBar">
                <small>차트 숫자를 쉬운 말로 풀어드려요.</small>
                <button type="button" className="helpChip" aria-pressed={showTechHelp} onClick={() => setShowTechHelp(v => !v)}>
                  <CircleHelp size={14} /> {showTechHelp ? "용어 뜻 접기" : "용어 뜻 보기"}
                </button>
              </div>
              <div className="metrics metricCards">
                {Object.entries(TECH_HELP).map(([k, info]) => {
                  const reading = ind[k] != null && info.read ? info.read(ind[k], s.price, ind) : null;
                  return (
                    <div key={k}>
                      <small>{info.label}</small>
                      <b>{fmt(ind[k])}</b>
                      {reading && <p className="metricRead">{reading}</p>}
                      {showTechHelp && <p className="metricDesc">{info.help}</p>}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <TradeReport stock={s} />
          )}
        </div>
      </div>
    </section>
  );
}
function NewsOutlook({stock, details = false}) {
  const signal = stock.newsOutlook;
  const expiry = Date.parse(signal?.expiresAt);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!Number.isFinite(expiry)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, expiry - Date.now()) + 10);
    return () => clearTimeout(timer);
  }, [expiry]);
  if (!signal || !Number.isFinite(expiry) || Math.max(now, Date.now()) >= expiry) return null;
  const bearish = signal.direction === "down";
  if (bearish && stock.plan?.eligible !== false) return null;
  const label = bearish ? "👎 비추" : "👍 강추";
  const description = bearish ? "차트 관망 · 뉴스의 2주 이내 주가 하락 전망" : "뉴스의 2주 이내 주가 상승 전망";
  if (!details) return <span className="outlookBadge" data-down={bearish} title={description}>{label}</span>;
  const date = value => new Date(value).toLocaleString("ko-KR", {timeZone:"Asia/Seoul"});
  return <div className="outlookEvidence" data-down={bearish}><b>{label} · {description}</b>
    <p>{signal.evidence}</p><small>{date(signal.publishedAt)} 기사 · {date(expiry)} KST까지</small>
    <p><a href={signal.url} target="_blank" rel="noreferrer">{signal.source} 원문 보기</a></p></div>;
}
function ReviewPrompt({ stock, demo }) {
  const field = useRef(null);
  const [message, setMessage] = useState("");
  const metric = (value, unit = "") => Number.isFinite(value) ? fmt(value) + unit : "자료 없음";
  const v = stock.valuation;
  const prompt = [
    `${stock.name} (${stock.symbol})에 대해 독립적으로 분석하고 한국어로 답해 주세요.`,
    demo && "아래 자료는 가상 예시입니다. 실제 시세와 구분해 주세요.",
    [stock.exchange, stock.sector, stock.business].filter(Boolean).join(" · "),
    `거래일 ${stock.bars?.at(-1)?.date ?? "자료 없음"} · 종가 ${metric(stock.price, " " + (stock.currency ?? ""))} · 전일 대비 ${metric(stock.change, "%")}`,
    stock.intraday && `국내 장중 조회가 ${metric(stock.intraday.price, "원")} · 조회 시각 ${stock.intraday.observedAt}`,
    `RSI ${metric(stock.indicators?.rsi)} · 20거래일 수익률 ${metric(stock.metrics?.ret20, "%")}`,
    `PER ${metric(v?.per, "배")} · PBR ${metric(v?.pbr, "배")} · ROE ${metric(v?.roe, "%")}`,
    stock.sourceUrl && `시세 출처 ${stock.sourceUrl}`,
    v?.sourceUrl && `재무 지표 출처 ${v.sourceUrl} (조회일 ${v.observedAt ?? "미상"})`,
    "최신 공시와 실적을 확인하고 같은 시장·업종의 경쟁사와 비교해 주세요. 상승 근거와 하락 위험을 각각 제시하고, 본인의 결론에 대한 가장 강한 반론도 검토해 주세요.",
    "사실과 추정을 구분하고 확인한 자료의 날짜와 원문 링크를 적어 주세요. 확인할 수 없는 수치는 추측하지 마세요. 마지막에 판단과 그 판단을 바꿀 조건을 짧게 요약해 주세요.",
  ].filter(Boolean).join("\n");
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setMessage("복사했습니다.");
    } catch {
      field.current.focus();
      field.current.select();
      setMessage("선택된 내용을 직접 복사해 주세요.");
    }
  }
  return <section className="panel reviewPrompt">
    <h3>다른 AI에 의견 묻기</h3>
    <textarea ref={field} aria-label={stock.name + " 분석 프롬프트"} readOnly value={prompt} rows={5}/>
    <button type="button" className="helpChip" onClick={copy}>프롬프트 복사</button>
    <small role="status">{message}</small>
  </section>;
}
function CompanyNews({stock, demo}) {
  return <><section className="panel news"><h2><Newspaper/> {stock.name} 관련 뉴스</h2>
    <small>최근 7일 · 최대 3건</small>
    <NewsOutlook stock={stock} details/>
    {stock.news?.length ? stock.news.map(n => <article key={n.url}>
      <small>{n.source} · {new Date(n.date).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})} KST</small>
      <h3><a href={n.url} target="_blank" rel="noreferrer">{n.title}</a></h3>
      {n.summary && <details className="newsSummary"><summary>기사 요약</summary><p lang={n.language}>{n.summary}</p></details>}
    </article>) : <p>{stock.newsError ? "뉴스를 불러오지 못했습니다." : "최근 7일 동안 수집된 관련 기사가 없습니다."}</p>}
  </section><ReviewPrompt key={stock.symbol} stock={stock} demo={demo}/></>;
}
function relativeVolume(stock) {
  const bars = stock.bars?.slice(-21);
  if (bars?.length !== 21 || !bars.every(b => Number.isFinite(b.volume) && b.volume >= 0)) return null;
  const average = bars.slice(0, -1).reduce((sum, b) => sum + b.volume, 0) / 20;
  return average > 0 ? bars[20].volume / average : null;
}
function SectorDirectory({universe, demo}) {
  const sectors = [...new Set(universe.map(s => s.sector))];
  const [sector, setSector] = useState(null);
  const [symbol, select] = useState(null);
  const [order, setOrder] = useState("volume");
  const rows = universe.filter(s => s.sector === sector)
    .map(stock => ({stock, ratio: relativeVolume(stock)}))
    .sort((a, b) => order === "change"
      ? (b.stock.change ?? -Infinity) - (a.stock.change ?? -Infinity)
      : (b.ratio ?? -1) - (a.ratio ?? -1));
  const stock = rows.find(row => row.stock.symbol === symbol)?.stock;
  return <section className="directory">
    <div className="sectorButtons">{sectors.map(name => <button key={name} aria-pressed={name===sector}
        onClick={() => {setSector(name); select(null);}}>{name} <small>{universe.filter(s=>s.sector===name).length}종목</small></button>)}</div>
    {sector && <><div className="listHead"><h3>{sector} 관심종목</h3>
        <div className="segments" role="group" aria-label="정렬">{[["volume", "거래량 배수순"], ["change", "등락률순"]].map(([key, label]) =>
          <button key={key} aria-pressed={order === key} onClick={() => setOrder(key)}>{label}</button>)}</div></div>
      <p className="muted">거래량은 최근 마감 거래량이 직전 20거래일 평균의 몇 배인지 나타냅니다.</p>
      <div className="sectorRows watchlist panel">{rows.map(({stock: s, ratio}) =>
      <button key={s.symbol} className="watchRow" aria-pressed={symbol===s.symbol} onClick={() => {
        select(s.symbol); requestAnimationFrame(() => document.getElementById("sector-report")?.scrollIntoView({behavior:"smooth",block:"start"}));
      }}>
        <Logo symbol={s.symbol} name={s.name}/>
        <span className="rowMain"><NewsOutlook stock={s}/><b>{s.name}</b><small>{s.symbol} · {s.exchange} · {s.business}</small></span>
        <span className="rowPrice">{s.price != null ? <><strong>{price(s.price,s.currency)}</strong>{Number.isFinite(s.change) && <Change value={s.change}/>}</> : <strong>시세 보류</strong>}
          <small>{ratio != null ? `거래량 ${fmt(ratio)}배` : "거래량 비교 보류"} · 뉴스 {s.news?.length || 0}건</small></span>
      </button>)}</div></>}
    {stock && <div id="sector-report">{stock.plan ? <Detail id="sector-chart" key={stock.symbol} s={stock}/> :
      <p>{stock.name}의 마감 시세를 확인하지 못해 가격 분석을 보류했습니다.</p>}<CompanyNews stock={stock} demo={demo}/></div>}
  </section>;
}
function ThemePicker() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  function choose(next) {
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem("signal-desk-theme", next);
    } catch {}
  }
  return (
    <div className="segments themePicker" role="group" aria-label="화면 테마">
      <button aria-label="밝게" aria-pressed={theme === "light"} onClick={() => choose("light")}><Sun size={16} /><span>밝게</span></button>
      <button aria-label="어둡게" aria-pressed={theme === "dark"} onClick={() => choose("dark")}><Moon size={16} /><span>어둡게</span></button>
    </div>
  );
}
function Recommendations({ data, marketData, pickLabel, currency, changeMarket }) {
  const rows = dailyThree(marketData);
  const ranking = buyRanking(marketData);
  const first = ranking[0];
  const values = valueRanking(marketData.universe);
  const dialog = useRef(null);
  const [symbol, setSymbol] = useState(null);
  const value = values.find(entry => entry.stock.symbol === symbol);
  const profile = data.universe?.find(stock => stock.symbol === symbol);
  const card = data.stocks.find(stock => stock.symbol === symbol);
  const stock = (profile || card) && {...profile, ...card};
  function open(stock) {
    setSymbol(stock.symbol);
    dialog.current.showModal();
  }
  return <>
    <div className="pickHeading">
      <h2>{pickLabel}</h2>
      <div className="segments" role="group" aria-label="종목 시장 선택">
        {[["KRW", "한국"], ["USD", "미국"]].map(([code, label]) =>
          <button key={code} aria-pressed={currency === code} onClick={() => changeMarket(code)}>{label}</button>)}
      </div>
    </div>
    <div className="dailyList buyRanking">
      {rows.length ? <ol>{rows.map(({stock, method, value}, i) =>
        <li key={stock.symbol}><button onClick={() => open(stock)}>
          <span>{i + 1}위</span><b>{stock.name}</b><small>{method} · {value}</small><ChevronRight size={16}/>
        </button></li>)}</ol> : <p>비교 가능한 종목이 없습니다.</p>}
    </div>
    <details className="moreRanks">
      <summary>매수·저평가 순위 더 보기</summary>
    <div className="recommendations pairedCards">
      <div className="buyRanking">
        <b>매수 추천 순위</b>{first && <small>{first.method} 기준</small>}
        {first ? <ol>{ranking.map(({stock, value}, i) =>
          <li key={stock.symbol}><button onClick={() => open(stock)}>
            <span>{i + 1}위</span> {stock.name} <small>{value}</small>
          </button></li>)}</ol> : <p>조건을 충족한 종목이 없습니다.</p>}
      </div>
      <div className="buyRanking valuePick">
        <b>업종 대비 저평가 순위</b>
        {values.length > 0 ? <>
          <small>같은 업종 평균보다 주가가 싼 순서 (PER 기준)</small>
          <ol>{values.map(({stock, gap}, i) => <li key={stock.symbol}>
            <button onClick={() => open(stock)}><span>{i + 1}위</span> {stock.name} <small>{fmt(gap * 100, 1)}% 낮음</small></button>
          </li>)}</ol>
        </> : <p>비교 가능한 후보 없음</p>}
      </div>
    </div>
    </details>
    {createPortal(<dialog className="stockDialog" ref={dialog} aria-labelledby="recommendation-name" onClose={() => setSymbol(null)}>
      <div className="sectionHead"><h2 id="recommendation-name">{stock?.name ?? "종목 정보"}</h2>
        <button onClick={() => dialog.current.close()}>닫기</button></div>
      {stock && <>
        <p>{[stock.symbol, stock.exchange, stock.sector, stock.business].filter(Boolean).join(" · ")}</p>
        {value && <section className="easyBox">
          <b>저평가 후보 선정 근거 (쉽게 보기)</b>
          <p>같은 시장·업종의 다른 흑자 회사 {value.peers}곳은 보통 1년 이익의 {fmt(value.median)}배(PER 중앙값) 가격에 거래돼요.
            이 회사는 {fmt(value.stock.valuation.per)}배라서 업종 평균보다 {fmt(value.gap * 100, 1)}% 더 싸게 거래되는 편이에요.</p>
          <small>PER이 낮을수록 버는 돈에 비해 가격이 싸다는 뜻이에요 · 네이버증권 {new Date(value.stock.valuation.observedAt).toLocaleDateString("ko-KR", {timeZone:"Asia/Seoul"})} 조회 · <a href={value.stock.valuation.sourceUrl} target="_blank" rel="noreferrer">지표 원문</a></small>
        </section>}
        {stock.price != null && <p>최근 종가 <strong>{price(stock.price, stock.currency)}</strong> {Number.isFinite(stock.change) && <Change value={stock.change}/>}</p>}
        {stock.bars?.length > 0 && stock.indicators ? <Detail key={symbol} id="recommendation-detail" s={stock}/> : <p>상세 시세 자료가 없습니다.</p>}
        <CompanyNews stock={stock} demo={data.demo}/>
      </>}
    </dialog>, document.body)}
  </>;
}
function NewsPage({ news }) {
  const [region, setRegion] = useState("");
  const [limit, setLimit] = useState(5);
  const sources = [...new Set(news.map(item => item.region).filter(Boolean))];
  const rows = news.filter(item => !region || item.region === region)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return <section className="panel news">
    <div className="segments" role="group" aria-label="뉴스 분류">
      {["", ...sources].map(name => <button key={name} aria-pressed={region === name}
        onClick={() => { setRegion(name); setLimit(5); }}>{name || "전체"}</button>)}
    </div>
    {rows.slice(0, limit).map((n, i) => <article key={n.url || n.title + i}>
      <small>{[n.source || n.region, new Date(n.date).toLocaleString("ko-KR", {
        timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit"
      })].filter(Boolean).join(" · ")}</small>
      <h3>{n.url ? <a href={n.url} target="_blank" rel="noreferrer">{n.title}</a> : n.title}</h3>
      {n.summary && <details className="newsSummary"><summary>기사 요약</summary><p lang={n.language}>{n.summary}</p></details>}
    </article>)}
    {!rows.length && <p>수집된 헤드라인이 없습니다.</p>}
    {rows.length > limit && <button className="readMore" onClick={() => setLimit(limit + 5)}>기사 더 보기 · {rows.length-limit}건 남음</button>}
  </section>;
}

function GuidePage() {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const groups = [
    ["자주 묻는 질문", GUIDE],
    ["종합 점수", Object.values(FACTOR_HELP)],
    ["차트 지표", Object.values(TECH_HELP).map(item => [item.label, item.help])],
    ["재무·분석 용어", Object.values(METRIC_HELP).map(item => [item.label, item.help])],
  ].map(([name, entries]) => [name, entries.filter(([label, answer]) =>
    [label, ...[answer].flat()].join(" ").toLowerCase().includes(needle))]);
  return <section className="panel guideLookup">
    <label htmlFor="guide-query">질문·용어 찾기</label>
    <input type="search" id="guide-query" placeholder="예: 손절가, PER" value={query} onChange={e => setQuery(e.target.value)}/>
    {groups.filter(([, entries]) => entries.length).map(([name, entries]) =>
      <details className="guideGroup" key={name + Boolean(needle)} open={Boolean(needle) || name === "자주 묻는 질문"}>
        <summary>{name} <small>{entries.length}</small></summary>
        {entries.map(([label, answer]) => <details className="guideEntry" key={label}>
          <summary>{label}</summary>
          {Array.isArray(answer) ? <ul>{answer.map(line => <li key={line}>{line}</li>)}</ul> : <p>{answer}</p>}
        </details>)}
      </details>)}
    {!groups.some(([, entries]) => entries.length) && <p role="status">일치하는 질문이나 용어가 없습니다.</p>}
  </section>;
}
function TopOnePage({ data }) {
  const result = overallRanking(data);
  const dialog = useRef(null);
  const [peekSymbol, setPeekSymbol] = useState(null);
  const peekStock = result.entries.find(row => row.stock.symbol === peekSymbol)?.stock;
  if (!result.winner) {
    return (
      <section className="panel topOneEmpty">
        <h2><Trophy /> 오늘의 1위</h2>
        <p>점수를 비교할 수 있는 종목 데이터가 없습니다.</p>
      </section>
    );
  }
  const entry = result.winner;
  const stock = entry.stock;
  const peer = peerValuation(stock, result.universe);
  const summary = easySummary(stock);
  const signal = stock.newsOutlook;
  const signalActive = signal && Number.isFinite(Date.parse(signal.expiresAt)) && Date.now() < Date.parse(signal.expiresAt);
  const signalDown = signalActive && signal.direction === "down" && stock.plan?.eligible === false;
  const signalUp = signalActive && signal.direction !== "down";
  const outlookLabel = signalUp ? "👍 강추 신호" : signalDown ? "👎 비추 신호" : "특이 신호 없음";
  const outlookDesc = signalUp
    ? "뉴스에서 2주 이내 상승 전망이 확인됐어요."
    : signalDown
    ? "뉴스에서 2주 이내 하락 전망이 확인됐어요."
    : "최근 2주 이내 상승·하락 전망 기사는 없어요.";
  const compareRows = result.entries.slice(0, 6);
  const scoreDigits = entry.unit === "배" ? 2 : 1;
  const strongest = entry.composite == null ? null : Object.entries(stock.composite?.factors ?? {})
    .filter(([key, score]) => FACTORS[key] && Number.isFinite(score))
    .sort((a, b) => b[1] - a[1])[0];
  const reasonLead = strongest ? `${FACTORS[strongest[0]]} 항목이 ${fmt(strongest[1], 1)}점으로 강점이며, ` : "";
  const basisLabel = entry.ai != null && entry.composite != null ? "AI·종합 평균" : entry.basisShort;
  const marketLabel = code => (code === "KRW" ? "🇰🇷 한국 주식" : "🇺🇸 미국 주식");
  return (
    <div className="topOneWrap">
      <section className="panel topOneHero">
        <div className="topOneBadges">
          <span className="marketTag">{marketLabel(stock.currency)}</span>
          <span className="tierTag">{result.tierLabel}</span>
        </div>

        <div className="topOneHeader">
          <div className="topOneIdentity">
            <Logo symbol={stock.symbol} name={stock.name} />
            <div>
              <h2>
                <NewsOutlook stock={stock} />
                {stock.name}
              </h2>
              <p className="muted">
                {[stock.symbol, stock.exchange || (stock.currency === "KRW" ? "KOSPI" : "NASDAQ"), stock.sector, stock.business]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <div className="topOnePriceRow">
                <strong>{price(stock.price, stock.currency)}</strong>
                {Number.isFinite(stock.change) && <Change value={stock.change} />}
                {stock.bars?.at(-1)?.date && <small>{stock.bars.at(-1).date} 종가</small>}
              </div>
            </div>
          </div>

          <div className="topOneScoreBox">
            <small>최종 통합 점수</small>
            <strong>
              {fmt(entry.score, scoreDigits)}
              <span>{entry.unit === "점" ? " / 100" : entry.unit}</span>
            </strong>
            <small>{entry.basisShort}</small>
          </div>
        </div>

        <p className="winnerReason"><strong>선정 이유</strong> {reasonLead}{basisLabel} {fmt(entry.score, scoreDigits)}{entry.unit}으로 평가 후보 {result.entries.length}개 중 1위예요.</p>
        {stock.risk && <p className="winnerRisk"><strong>위험 요인</strong> {stock.risk}</p>}
        <details className="winnerBasis"><summary>선정 이유와 평가 지표</summary>
        <div className="topOneChecks">
          <div className="checkCard">
            <small>AI 종합 평가</small>
            <strong>{entry.ai != null ? `${entry.ai}점` : "미생성"}</strong>
            <p>{entry.ai != null ? "AI가 차트·재무·뉴스를 모두 읽고 매긴 점수예요." : "이번 리포트에는 AI 점수가 없어요."}</p>
          </div>
          <div className="checkCard">
            <small>6대 지표 종합 점수</small>
            <strong>{entry.composite != null ? `${fmt(entry.composite, 1)}점` : "자료 없음"}</strong>
            <p>추세·모멘텀·밸류에이션·안정성·수급·손익비를 합산했어요.</p>
          </div>
          <div className="checkCard">
            <small>매수 조건 · 손익비</small>
            <strong>{stock.plan?.eligible ? "✅ 조건부 매수 통과" : "⏸️ 관망 (지켜보기)"}</strong>
            <p>
              {stock.plan?.ratio != null
                ? `손익비 ${fmt(stock.plan.ratio)}배 (기준 1.50배 이상)`
                : "손익비 계산 자료가 없어요."}
            </p>
          </div>
          <div className="checkCard">
            <small>업종 대비 가격 (PER)</small>
            <strong>
              {peer
                ? peer.gap > 0
                  ? `평균보다 ${fmt(peer.gap * 100, 1)}% 저렴`
                  : peer.gap < 0
                  ? `평균보다 ${fmt(-peer.gap * 100, 1)}% 높음`
                  : "업종 평균과 비슷"
                : stock.valuation?.per != null
                ? `PER ${fmt(stock.valuation.per, 1)}배`
                : "비교 자료 없음"}
            </strong>
            <p>
              {peer
                ? `이 회사 ${fmt(peer.per, 1)}배 vs 같은 업종 ${peer.peers}곳 중앙값 ${fmt(peer.median, 1)}배`
                : "같은 업종 비교 후보가 부족하거나 PER 자료가 없어요."}
            </p>
          </div>
          <div className="checkCard">
            <small>뉴스 2주 전망</small>
            <strong>{outlookLabel}</strong>
            <p>{outlookDesc}</p>
          </div>
        </div>

        <div className="topOneMethod">
          <b>어떻게 1위로 뽑혔나요?</b>
          <p>
            한국과 미국 전체 후보 {result.totalCount}개 가운데
            {result.eligibleCount > 0
              ? ` 매수 조건을 통과한 ${result.eligibleCount}개 종목을 중심으로 평가했고, `
              : " 검증된 종목들을 비교했고, "}
            <b>{entry.basis}</b>에서 가장 높은 점수를 받아 오늘의 1위가 되었어요.
          </p>
        </div>

        {stock.reason && (
          <div className="topOneVoices">
            {stock.reason && (
              <div className="voiceCard good">
                <b><Sparkles size={15} /> AI가 꼽은 1위 이유</b>
                <p>{stock.reason}</p>
              </div>
            )}
          </div>
        )}

        {summary.length > 0 && (
          <div className="easyBox">
            <b>1위 종목 요약</b>
            <ul>
              {summary.map(line => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        </details>
        {stock.plan?.entry != null && (
          <details className="winnerBasis"><summary>매수·손절·매도 참고 가격</summary>
          <div className="tradeLevels">
            {[
              ["매수가", stock.plan.entry, "최근 한 달 평균선(20일선) 근처"],
              ["손절가", stock.plan.stop, "손해를 줄이는 기준 (하루 변동폭 × 1.5 아래)"],
              ["매도가", stock.plan.sell, "최근 한 달 중 가장 높았던 가격"],
            ].map(([label, value, basis]) => (
              <div key={label}>
                <small>{stock.plan.eligible ? "참고" : "시나리오"} {label}</small>
                <strong>{price(value, stock.currency)}</strong>
                <small>{basis}</small>
              </div>
            ))}
          </div></details>
        )}
      </section>

      {compareRows.length > 1 && (
        <details className="overviewFold"><summary>상위 {compareRows.length}개 종목 비교</summary>
          <div className="panel watchlist">
            {compareRows.map((row, i) => {
              const s = row.stock;
              const isWinner = i === 0;
              return (
                <button
                  key={s.symbol}
                  className={"watchRow" + (isWinner ? " winnerRow" : "")}
                  onClick={() => {
                    setPeekSymbol(s.symbol);
                    dialog.current?.showModal();
                  }}
                >
                  <span className={"rankNo" + (isWinner ? " gold" : "")}>{i + 1}</span>
                  <Logo symbol={s.symbol} name={s.name} />
                  <span className="rowMain">
                    <NewsOutlook stock={s} />
                    <b>{s.name}</b>
                    <small>
                      {s.currency === "KRW" ? "한국" : "미국"} · {s.symbol}
                      {row.ai != null && ` · AI ${row.ai}점`}
                      {row.composite != null && ` · 종합 ${fmt(row.composite, 1)}점`}
                    </small>
                  </span>
                  <span className="rowPrice">
                    <strong className="compareScore">
                      {fmt(row.score, row.unit === "배" ? 2 : 1)}
                      {row.unit}
                    </strong>
                    <small>
                      {price(s.price, s.currency)} · {Number.isFinite(s.change) ? `${s.change > 0 ? "+" : ""}${fmt(s.change)}%` : ""}
                    </small>
                  </span>
                  <ChevronRight className="rowArrow" size={18} />
                </button>
              );
            })}
          </div>
        </details>
      )}

      {stock.bars?.length > 0 && stock.indicators && (
        <details className="overviewFold"><summary>차트와 상세 분석</summary><Detail key={stock.symbol} id="top1-detail" s={stock} /></details>
      )}
      <details className="overviewFold"><summary>종목 뉴스와 검토 메모</summary><CompanyNews stock={stock} demo={data.demo} /></details>

      {createPortal(
        <dialog
          className="stockDialog"
          ref={dialog}
          aria-labelledby="top1-peek-name"
          onClose={() => setPeekSymbol(null)}
        >
          <div className="sectionHead">
            <h2 id="top1-peek-name">{peekStock?.name ?? "종목 정보"}</h2>
            <button onClick={() => dialog.current?.close()}>닫기</button>
          </div>
          {peekStock && (
            <>
              <p>
                {[peekStock.symbol, peekStock.exchange, peekStock.sector, peekStock.business]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {peekStock.price != null && (
                <p>
                  최근 종가 <strong>{price(peekStock.price, peekStock.currency)}</strong>{" "}
                  {Number.isFinite(peekStock.change) && <Change value={peekStock.change} />}
                </p>
              )}
              {peekStock.bars?.length > 0 && peekStock.indicators ? (
                <Detail key={peekStock.symbol} id="top1-peek-detail" s={peekStock} />
              ) : (
                <p>상세 시세 자료가 없습니다.</p>
              )}
              <CompanyNews stock={peekStock} demo={data.demo} />
            </>
          )}
        </dialog>,
        document.body,
      )}
    </div>
  );
}
function Dashboard({ data }) {
  const koreanDay = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Seoul"});
  const pickLabel = data.demo ? "예시 추천주" : koreanDay.format(new Date(data.asOf)) === koreanDay.format(new Date()) ? "오늘의 추천주" : "최근 리포트 추천주";
  const [currency, setCurrency] = useState("KRW");
  const marketName = currency === "KRW" ? "한국 주식" : "미국 주식";
  const marketData = marketReport(data, currency);
  const {stocks: marketStocks, ranked} = marketData;
  const [selected, select] = useState(0),
    [page, setPage] = useState(() => {
      const t = new URLSearchParams(location.search).get("tab");
      return ["desk", "news", "guide", "top1"].includes(t) ? t : "desk";
    });
  const menu = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  function navigate(next) {
    setPage(next);
    menu.current.close();
    window.scrollTo(0, 0);
  }
  const time = new Date(data.asOf),
    date = time.toLocaleDateString("ko-KR", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    });
  return (
    <>
      <header>
        <div className="navwrap">
          <button className="menuToggle" aria-label="메뉴 열기" aria-haspopup="dialog" aria-controls="site-menu"
            aria-expanded={menuOpen} onClick={() => { menu.current.showModal(); setMenuOpen(true); }}>
            <Menu size={22} />
          </button>
          <div className="brand">
            <span className="brandmark">
              <AudioLines size={24} />
            </span>
            Signal<span>Desk</span>
          </div>
          <span className="headerStatus">
            <i />
            {data.demo ? "가상 시세 · 데모" : data.source + " · 일봉"}
          </span>
          <ThemePicker />
        </div>
      </header>
      <dialog id="site-menu" ref={menu} className="sideMenu" aria-labelledby="menu-title"
        onClose={() => setMenuOpen(false)} onClick={e => {
          if (e.target === menu.current && e.clientX >= menu.current.getBoundingClientRect().right) menu.current.close();
        }}>
        <div className="menuHead"><strong id="menu-title">메뉴</strong>
          <button className="menuToggle" aria-label="메뉴 닫기" onClick={() => menu.current.close()}><X size={22}/></button>
        </div>
        <nav aria-label="주 메뉴">
          {[
            ["desk", "대시보드", LayoutDashboard], ["news", "시장 뉴스", Newspaper],
            ["guide", "쉬운 가이드", BookOpen], ["top1", "오늘의 1위", Trophy],
          ].map(([key, label, Icon]) => <button key={key} aria-current={page === key ? "page" : undefined}
            onClick={() => navigate(key)}><Icon size={20}/>{label}</button>)}
        </nav>
      </dialog>
      <main>
        <section className="briefing">
        <div className="titleRow">
          <div className="dashboardHeading">
            <h1>
              {page === "desk"
                ? "마켓 대시보드"
                : page === "news"
                ? "시장 뉴스"
                : page === "guide"
                ? "쉬운 용어 가이드"
                : data.demo
                ? "예시 오늘의 1위"
                : "오늘의 1위"}
            </h1>
          </div>
          <div className="date">
            <CalendarDays size={16} />
            {date}
          </div>
        </div>
        {page === "desk" && <Recommendations data={data} marketData={marketData} pickLabel={pickLabel}
          currency={currency} changeMarket={code => {setCurrency(code); select(0);}}/>}
        {data.demo && <p className="subtitle">데모 · 가상 시세와 추천입니다.</p>}
        {page !== "guide" && data.publishedAt && <p className="subtitle published">브리핑 게시 {new Date(data.publishedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})} · 한국시간</p>}
        </section>
        {page === "guide" ? (
          <GuidePage />
        ) : page === "top1" ? (
          <TopOnePage data={data} />
        ) : page === "news" ? (
          <NewsPage news={data.news} />
        ) : (
          <>
            <details className="overviewFold">
              <summary>시장 지수와 투자 심리 <small>최근 거래일 종가</small></summary>
            <div className="marketGrid">
              {data.markets.map((m, i) => (
                <article className="panel market" key={m.symbol}>
                  <div className="marketName">
                    <span className={"flag " + (i > 1 ? "kr" : "us")}>
                      {i > 1 ? "🇰🇷" : "🇺🇸"}
                    </span>
                    {m.name}
                  </div>
                  {MARKET_HELP[m.symbol] && <small className="marketHint">{MARKET_HELP[m.symbol]}</small>}
                  <strong>{fmt(m.price)}</strong>
                  <Change value={m.change} />
                  <Spark bars={m.bars} change={m.change} id={"m" + i} />
                  <small className="asof">{m.bars.at(-1).date}</small>
                </article>
              ))}
              <Sentiment score={data.sentiment} />
            </div>
            </details>
            {data.universe && <details className="overviewFold">
              <summary>업종별 종목 찾기 <small>{data.universe.length}종목</small></summary>
              <SectorDirectory universe={data.universe} demo={data.demo}/>
            </details>}
            {(ranked || !data.universe) && <details className="overviewFold"><summary>{marketName} 종목별 분석</summary><div className="sectionHead picksHead">
              <h2>
                <Sparkles /> {marketName} · {ranked ? <>오늘의 AI 추천주 <em>TOP {marketStocks.length}</em></> : "후보 종목 종가"}
              </h2>
              <small>{ranked ? "AI 점수순" : "동일 거래일 종가 대조"}</small>
            </div>
            <div className="panel watchlist">
              {marketStocks.map((s, i) => (
                <button
                  className="watchRow"
                  key={s.symbol}
                  aria-pressed={selected === i}
                  onClick={() => {
                    select(i);
                    document
                      .getElementById("detail")
                      ?.scrollIntoView({
                        behavior: "smooth",
                        block: "nearest",
                      });
                  }}
                >
                  {ranked && <span className="rankNo">{i + 1}</span>}
                  <Logo symbol={s.symbol} name={s.name} />
                  <span className="rowMain">
                    <NewsOutlook stock={s}/><b>{s.name}</b>
                    <small>
                      {s.symbol} · {s.exchange || (s.currency === "KRW" ? "KOSPI" : "NASDAQ")}
                      {ranked && ` · AI 점수 ${s.score}`}
                      {s.composite?.total != null && ` · 종합 ${fmt(s.composite.total, 1)}점`}
                    </small>
                    {s.reason && <small className="rowReason">{s.reason}</small>}
                  </span>
                  <span className="rowPrice">
                    <strong>{price(s.price, s.currency)}</strong>
                    <Change value={s.change} />
                    <small>{s.bars.at(-1).date} 종가</small>
                  </span>
                  <ChevronRight className="rowArrow" size={18} />
                </button>
              ))}
            </div>
            {data.excluded?.length > 0 && <p className="subtitle">종가 확인 보류 · {data.excluded.join(", ")}</p>}
            {marketStocks[selected] && <Detail
              key={marketStocks[selected].symbol}
              s={marketStocks[selected]}
            />}{marketStocks[selected] && <CompanyNews stock={marketStocks[selected]} demo={data.demo}/>}</details>}
          </>
        )}
        <PushSettings />
      </main>
      <footer>
        <ShieldCheck size={15} />본 정보는 AI의 데이터 분석 결과이며 투자 권유가
        아닙니다
      </footer>
    </>
  );
}
async function load(file = "latest.json") {
  if (file === "latest.json" && new URLSearchParams(location.search).get("demo") === "1")
    return (await fetch(import.meta.env.BASE_URL + "demo.json")).json();
  const response = await fetch(import.meta.env.BASE_URL + file, { cache: "no-store" });
  if (response.ok && response.headers.get("content-type")?.includes("json"))
    {
      const data = await response.json();
      if (data.source !== "네이버증권") throw Error("네이버증권 시세 갱신이 필요합니다. 수집기를 실행해 주세요.");
      return data;
    }
  if (
    response.status === 404 ||
    (response.ok && response.headers.get("content-type")?.includes("html"))
  )
    throw Error("저장된 시세가 없습니다. Python 수집기를 실행해 주세요.");
  throw Error("데이터를 불러오지 못했습니다.");
}
function App() {
  const [data, setData] = useState(null),
    [error, setError] = useState(false);
  useEffect(() => {
    let active = true, loading = false, releaseTimer;
    const display = next => {
      if (active) setData(old => old && Date.parse(old.asOf) >= Date.parse(next.asOf) ? old : next);
    };
    async function refresh() {
      if (loading) return;
      loading = true;
      try {
        const next = await load();
        if (!active) return;
        clearTimeout(releaseTimer);
        const delay = Date.parse(next.visibleFrom) - Date.now();
        if (delay > 0) {
          releaseTimer = setTimeout(() => display(next), delay);
          display(await load("previous.json"));
        } else {
          display(next);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        loading = false;
      }
    }
    refresh();
    const timer = setInterval(refresh, 60000);
    const onVisible = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(releaseTimer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return data ? (
    <Dashboard data={data} />
  ) : (
    <main>
      <ThemePicker />
      {error
        ? <>{error} <a href="?demo=1">가상 데이터 데모 보기</a></>
        : "시장 데이터를 불러오는 중…"}
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
