import unittest
from datetime import datetime, timedelta
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import Mock, patch

from backend import pipeline


class IndexRetryTest(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 3, 8, 22, 40, tzinfo=pipeline.KST)
        self.rows = []
        for i in range(90, 0, -1):
            day = self.now - timedelta(days=i)
            self.rows.append(dict(localDate=day.strftime("%Y%m%d"), openPrice=99,
                                  highPrice=101, lowPrice=98, closePrice=100, accumulatedTradingVolume=100))
        self.elapsed = 0
        self.table_calls = 0
        self.chart_calls = 0

    def sleep(self, seconds):
        self.elapsed += seconds

    def run_collection(self, prices, collect):
        def fetch(url, **kwargs):
            if "/chart/" in url:
                self.chart_calls += 1
                return Mock(json=lambda: self.rows)
            self.table_calls += 1
            date, price = next(prices)
            return Mock(json=lambda: [dict(localTradedAt=date, closePrice=price)])

        with patch.object(pipeline, "INDICES", {"^KS11": "KOSPI"}), patch.object(pipeline, "fetch", fetch), \
             patch.object(pipeline.time, "monotonic", lambda: self.elapsed), patch.object(pipeline.time, "sleep", self.sleep):
            return collect()

    def test_rechecks_both_sources_until_date_and_price_match(self):
        prices = iter([("2026-12-01", 100), ("2026-12-02", 101), ("2026-12-02", 100)])
        markets = self.run_collection(prices, lambda: pipeline.verified_markets(self.now, cloud=True))
        self.assertEqual(markets[0]["price"], 100)
        self.assertEqual((self.chart_calls, self.table_calls, self.elapsed), (3, 3, 20))

    def test_persistent_mismatch_preserves_previous_report(self):
        with TemporaryDirectory() as directory:
            output = Path(directory) / "latest.json"
            output.write_bytes(b"previous report")
            with patch.object(pipeline, "OUTPUT", output), patch.object(pipeline, "datetime", wraps=datetime) as clock:
                clock.now.return_value = self.now
                with self.assertRaises(pipeline.ClosingPriceMismatch):
                    self.run_collection(iter([("2026-12-02", 101)] * 3), lambda: pipeline.collect(cloud=True))
            self.assertEqual(output.read_bytes(), b"previous report")
            self.assertEqual(self.elapsed, 20)
