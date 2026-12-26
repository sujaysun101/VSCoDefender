import sys, unittest
from datetime import date
sys.path.insert(0, "tools")
from cve_age import Finding, days_open, age_report, stale_findings

TODAY = date(2026, 12, 25)
F = [
    Finding("CVE-1", "critical", date(2026, 12, 15)),
    Finding("CVE-2", "critical", date(2026, 9, 26)),
    Finding("CVE-3", "low", date(2026, 12, 20)),
    Finding("CVE-4", "high", date(2026, 1, 1), date(2026, 2, 1)),
]

class T(unittest.TestCase):
    def test_days_open(self):
        self.assertEqual(days_open(F[0], TODAY), 10)
        self.assertEqual(days_open(F[3], TODAY), 31)
    def test_report(self):
        r = age_report(F, TODAY)
        self.assertEqual(r["critical"], {"count": 2, "max_days": 90, "avg_days": 50.0})
        self.assertNotIn("high", r)
        self.assertEqual(r["low"]["count"], 1)
    def test_stale(self):
        self.assertEqual([f.cve for f in stale_findings(F, TODAY, 90)], ["CVE-2"])
        self.assertEqual(stale_findings(F, TODAY, 365), [])

if __name__ == "__main__":
    unittest.main()
