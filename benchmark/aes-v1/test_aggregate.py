import unittest
from aggregate import paired, percentile, summarize


class AggregationTests(unittest.TestCase):
    def row(self, verified, elapsed, timed_out, comparable=None, incomplete=None):
        return dict(verified=verified, elapsedMs=elapsed, timedOut=timed_out, provenLength=3 if verified else None,
                    cancelled=False, failure=None, invalid=0, comparable=comparable, incomplete=incomplete,
                    longerDeltas=[], nondominated=None, paretoAgreement=None, candidates=[])

    def test_planned_denominator_and_timeouts(self):
        stats = summarize([self.row(True, 10, False), self.row(False, 2400, True)], 4)
        self.assertEqual((stats["completed"],stats["planned"],stats["discovery_rate"]), (2,4,.5))
        self.assertEqual(stats["median_ms"],1205)
        self.assertEqual(stats["p95_ms"],2400)
        self.assertEqual(stats["successful_median_ms"],10)
        self.assertIsNone(summarize([],4)["timeout_rate"])
        self.assertIsNone(percentile([], .95))

    def test_pairing_and_missing_vectors(self):
        a, b = self.row(True,10,False,0,2), self.row(False,2400,True,0,0)
        self.assertEqual(paired([(a,b),(b,a)])["left_only"],1)
        self.assertEqual(summarize([a,b],2)["pooled_vector_rate"],0)
        self.assertIsNone(summarize([a,b],2)["longer_eligible_rate"])


if __name__ == "__main__":
    unittest.main()
