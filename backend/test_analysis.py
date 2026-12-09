import unittest
from datetime import datetime, timedelta
from unittest.mock import Mock, patch

import pandas as pd
import requests

from backend import market_news, pipeline
from backend.metrics import attach_scores, fundamental_metrics, technical_metrics
from backend.news_outlook import news_outlook
from backend.trade_plan import trade_plan

NOW = datetime(2026, 12, 3, 8, 22, tzinfo=pipeline.KST)


def bars(closes, spread=1.0):
    start = NOW - timedelta(days=len(closes))
    return [dict(date=(start + timedelta(days=i)).date().isoformat(), open=c, high=c + spread,
                 low=c - spread, close=c, volume=100) for i, c in enumerate(closes)]


class IndicatorTest(unittest.TestCase):
    def test_nasdaq_close_matches_display_precision(self):
        close = pipeline.displayed_close(24026.105)
        self.assertEqual(close, pipeline.displayed_close("24,026.11"))
        self.assertNotEqual(close, pipeline.displayed_close("24,026.10"))

    def test_rising_series_is_overbought_with_ordered_averages(self):
        frame = pd.DataFrame({"Close": [float(100 + i) for i in range(90)]})
        result = pipeline.indicators(frame)
        self.assertEqual(result["rsi"], 100.0)
        self.assertGreater(result["ma5"], result["ma20"])
        self.assertGreater(result["ma20"], result["ma60"])
        self.assertGreater(result["upper"], result["ma20"])
        self.assertLess(result["lower"], result["ma20"])

    def test_flat_series_is_neutral(self):
        result = pipeline.indicators(pd.DataFrame({"Close": [100.0] * 90}))
        self.assertEqual(result["rsi"], 50)
        self.assertEqual(result["macd"], 0)
        self.assertEqual(result["upper"], result["lower"])


class TradePlanTest(unittest.TestCase):
    def stock(self, closes, **indicators):
        ind = dict(ma20=100.0, ma60=95.0, macd=1.0, signal=0.5)
        ind.update(indicators)
        return dict(bars=bars(closes), indicators=ind, currency="USD")

    def test_trend_momentum_and_ratio_make_candidate_eligible(self):
        plan = trade_plan(self.stock([100.0] * 29 + [104.0]))
        self.assertTrue(plan["eligible"])
        self.assertLess(plan["stop"], plan["entry"])
        self.assertLess(plan["entry"], plan["sell"])
        self.assertGreaterEqual(plan["ratio"], 1.5)

    def test_negative_momentum_means_watch_only(self):
        plan = trade_plan(self.stock([100.0] * 29 + [104.0], macd=-1.0))
        self.assertFalse(plan["eligible"])
        self.assertIn("entry", plan)

    def test_too_few_bars_gives_no_price_levels(self):
        plan = trade_plan(self.stock([100.0] * 10))
        self.assertFalse(plan["eligible"])
        self.assertNotIn("entry", plan)


class NewsOutlookTest(unittest.TestCase):
    def stock(self, title, hours_ago=2, eligible=None):
        article = dict(title=title, summary="", source="Test", url="https://example.com/a",
                       date=(NOW - timedelta(hours=hours_ago)).isoformat())
        plan = None if eligible is None else dict(eligible=eligible)
        return dict(symbol="005930.KS", name="삼성전자", news=[article], plan=plan)

    def test_bullish_forecast_with_horizon_is_detected(self):
        signal = news_outlook(self.stock("삼성전자 주가 향후 2주 이내 상승 전망"), NOW)
        self.assertEqual((signal["direction"], signal["days"]), ("up", 14))

    def test_forecast_expires_with_horizon(self):
        self.assertIsNone(news_outlook(self.stock("삼성전자 주가 향후 3일 이내 상승 전망", hours_ago=24 * 4), NOW))

    def test_bearish_forecast_ignored_when_chart_is_eligible(self):
        title = "삼성전자 주가 향후 1주 이내 하락 전망"
        self.assertIsNone(news_outlook(self.stock(title, eligible=True), NOW))
        self.assertEqual(news_outlook(self.stock(title, eligible=False), NOW)["direction"], "down")

    def test_negated_or_untimed_statements_are_ignored(self):
        self.assertIsNone(news_outlook(self.stock("삼성전자 주가 향후 2주 이내 상승 어렵다는 전망"), NOW))
        self.assertIsNone(news_outlook(self.stock("삼성전자 주가 상승 전망"), NOW))


class SummarizeTest(unittest.TestCase):
    def test_short_text_is_returned_and_long_text_is_capped(self):
        self.assertEqual(market_news.summarize(" short "), "short")
        long_text = " ".join(f"Sentence number {i} about markets and rates." for i in range(100))
        self.assertLessEqual(len(market_news.summarize(long_text)), 600)


class FetchRetryTest(unittest.TestCase):
    def response(self, status):
        response = Mock(status_code=status)
        response.raise_for_status.side_effect = None if status < 400 else requests.HTTPError(str(status))
        return response

    def run_fetch(self, outcomes):
        with patch.object(market_news.requests, "get", side_effect=outcomes) as get, \
             patch.object(market_news.time, "sleep"):
            try:
                return market_news.fetch("https://example.com"), get.call_count
            except requests.RequestException as err:
                return err, get.call_count

    def test_recovers_from_transient_errors(self):
        ok = self.response(200)
        result, calls = self.run_fetch([self.response(503), requests.ConnectionError(), ok])
        self.assertIs(result, ok)
        self.assertEqual(calls, 3)

    def test_gives_up_after_three_attempts(self):
        result, calls = self.run_fetch([self.response(503)] * 3)
        self.assertIsInstance(result, requests.HTTPError)
        self.assertEqual(calls, 3)

    def test_client_errors_are_not_retried(self):
        result, calls = self.run_fetch([self.response(404)])
        self.assertIsInstance(result, requests.HTTPError)
        self.assertEqual(calls, 1)


class AnalyzeTest(unittest.TestCase):
    context = dict(markets=[], stocks=[dict(symbol="A"), dict(symbol="B"), dict(symbol="C")], news={})

    def reply(self, symbols):
        picks = [dict(symbol=s, score=90 - i, reason="r", risk="k") for i, s in enumerate(symbols)]
        body = dict(candidates=[dict(content=dict(parts=[dict(text=__import__("json").dumps(picks))]))])
        return Mock(json=lambda: body, raise_for_status=lambda: None)

    def analyze(self, replies):
        env = dict(GEMINI_API_KEY="k", GEMINI_MODEL="m")
        with patch.dict(pipeline.os.environ, env), patch.object(pipeline.requests, "post", side_effect=replies) as post, \
             patch.object(pipeline.time, "sleep"):
            try:
                return pipeline.analyze(self.context), post.call_count
            except ValueError as err:
                return err, post.call_count

    def test_valid_picks_are_sorted_by_score(self):
        picks, calls = self.analyze([self.reply(["A", "B", "C"])])
        self.assertEqual([p.symbol for p in picks], ["A", "B", "C"])
        self.assertEqual(calls, 1)

    def test_market_with_one_candidate_accepts_one_pick(self):
        self.context = dict(stocks=[dict(symbol="A")], markets=[], news={})
        picks, calls = self.analyze([self.reply(["A"])])
        self.assertEqual([p.symbol for p in picks], ["A"])
        self.assertEqual(calls, 1)

    def test_invalid_symbol_is_retried_once_then_rejected(self):
        result, calls = self.analyze([self.reply(["A", "B", "Z"])] * 2)
        self.assertIsInstance(result, ValueError)
        self.assertEqual(calls, 2)

    def test_second_attempt_can_succeed(self):
        picks, calls = self.analyze([self.reply(["A", "A", "B"]), self.reply(["C", "B", "A"])])
        self.assertEqual(len(picks), 3)
        self.assertEqual(calls, 2)


class MetricsTest(unittest.TestCase):
    def frame(self, closes):
        rows = bars(closes)
        frame = pd.DataFrame(rows).rename(columns=str.capitalize).set_index(pd.to_datetime([r["date"] for r in rows]))
        return frame[["Open", "High", "Low", "Close", "Volume"]]

    def test_technical_metrics_for_steady_uptrend(self):
        m = technical_metrics(self.frame([100.0 + i for i in range(200)]))
        self.assertGreater(m["ret20"], 0)
        self.assertGreater(m["ret120"], m["ret20"])
        self.assertEqual(m["fromHigh52"], round(100 * (299 / 300 - 1), 2))
        self.assertGreater(m["rangePos52"], 90)
        self.assertEqual(m["drawdown60"], 0)
        self.assertEqual(m["upVolumeShare"], 100)
        self.assertTrue(all(v is None or isinstance(v, float) for v in m.values()))

    def test_fundamentals_parse_naver_display_values(self):
        infos = [dict(code="per", value="6.00배"), dict(code="eps", value="31,809원"), dict(code="bps", value="92,903원"),
                 dict(code="pbr", value="2.05배"), dict(code="dividendYieldRatio", value="2.94%"),
                 dict(code="cnsPer", value="N/A"), dict(code="marketValue", value="1,116조 546억")]
        f = fundamental_metrics(infos)
        self.assertEqual((f["per"], f["pbr"], f["dividendYield"], f["forwardPer"]), (6.0, 2.05, 2.94, None))
        self.assertAlmostEqual(f["roe"], 34.24, places=2)

    def test_loss_making_company_has_no_per_or_valuation_credit(self):
        f = fundamental_metrics([dict(code="per", value="-3.20배"), dict(code="eps", value="-1.5"), dict(code="bps", value="10")])
        self.assertIsNone(f["per"])
        self.assertLess(f["roe"], 0)

    def candidate(self, symbol, per, closes):
        frame = self.frame(closes)
        stock = dict(symbol=symbol, name=symbol, sector="x", currency="USD", price=float(closes[-1]),
                     bars=bars(closes), indicators=pipeline.indicators(frame), metrics=technical_metrics(frame),
                     valuation=fundamental_metrics([dict(code="per", value=f"{per}배"), dict(code="eps", value="5"),
                                                    dict(code="bps", value="20"), dict(code="pbr", value="1.5배")]))
        stock["plan"] = trade_plan(stock)
        return stock

    def test_composite_rewards_cheaper_valuation_against_sector_peers(self):
        closes = [100.0 + i % 7 + i * 0.2 for i in range(200)]
        universe = [self.candidate(f"S{i}", per, closes) for i, per in enumerate([30, 25, 20, 10, 15])]
        attach_scores(universe)
        cheap, expensive = universe[3]["composite"], universe[0]["composite"]
        self.assertGreater(cheap["factors"]["valuation"], expensive["factors"]["valuation"])
        self.assertGreater(cheap["total"], expensive["total"])
        self.assertEqual(cheap["factors"]["trend"], expensive["factors"]["trend"])
        self.assertTrue(0 <= cheap["total"] <= 100)

    def test_missing_valuation_is_renormalised_not_zeroed(self):
        closes = [100.0 + i % 7 + i * 0.2 for i in range(200)]
        stock = self.candidate("S0", 10, closes)
        stock["valuation"] = None
        attach_scores([stock])
        self.assertIsNone(stock["composite"]["factors"]["valuation"])
        self.assertAlmostEqual(stock["composite"]["coverage"], 0.8)
        self.assertGreater(stock["composite"]["total"], 0)


class CoverageGuardTest(unittest.TestCase):
    def test_outage_keeps_previous_report(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory
        catalog = {f"S{i}": dict(symbol=f"S{i}", name=f"S{i}", exchange="NASDAQ", sector="x") for i in range(5)}
        with TemporaryDirectory() as directory:
            output = Path(directory) / "latest.json"
            output.write_bytes(b"previous report")
            with patch.object(pipeline, "OUTPUT", output), patch.object(pipeline, "CATALOG", catalog), \
                 patch.object(pipeline, "verified_markets", return_value=[]), \
                 patch.object(pipeline, "history", side_effect=requests.ConnectionError), \
                 patch.object(pipeline, "company_news", return_value=[]):
                with self.assertRaises(RuntimeError):
                    pipeline.collect()
            self.assertEqual(output.read_bytes(), b"previous report")


if __name__ == "__main__":
    unittest.main()
