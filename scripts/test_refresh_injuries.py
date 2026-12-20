import unittest

from refresh_injuries import build_history


class InjuryHistoryTest(unittest.TestCase):
    def setUp(self):
        self.league = {
            "year": "2026",
            "nflTeams": {"1": {"id": "1", "byeWeek": 2}, "2": {"id": "2", "byeWeek": 0}},
            "ffTeams": {"a": {"rosters": {"1": {"rostered": ["7"]}}}},
        }
        self.rosters = [
            dict(week=w, team="KC", gsis_id="p", espn_id="7", position="WR",
                 status=status, status_description_abbr=code)
            for w, status, code in [(1, "ACT", "A01"), (3, "INA", "A01"), (4, "RES", "R01"),
                                    (5, "ACT", "A01"), (6, "RES", "R40")]
        ]
        self.reports = [
            dict(week=w, gsis_id="p", report_status="Questionable",
                 report_primary_injury="Knee", report_secondary_injury="")
            for w in range(1, 7)
        ]
        self.snaps = [
            dict(week=w, team=team, gsis_id="other", offense_pct="1")
            for w in range(1, 7) for team in ("KC", "NYG") if team != "KC" or w != 2
        ] + [dict(week=w, team="KC", gsis_id="p", offense_pct="0.10") for w in (1, 5)]

    def build(self):
        return build_history(self.league, 6, self.rosters, self.reports, self.snaps)["events"]

    def test_bye_and_ir_form_one_absence_and_return_and_suspension_do_not_count(self):
        self.assertEqual(self.build(), [
            dict(playerId="7", previous=1, snapPct=10, reason="Knee", weeks=[3, 4])
        ])

    def test_week_one_scratch_and_healthy_benching(self):
        self.snaps = [s for s in self.snaps if s["gsis_id"] != "p" or s["week"] != 1]
        self.rosters[0]["status"] = "INA"
        self.reports[2]["report_primary_injury"] = "Not injury related - personal matter"
        self.assertEqual(self.build(), [
            dict(playerId="7", previous=None, reason="Knee", weeks=[1])
        ])

    def test_partial_week_rejected(self):
        self.snaps = [s for s in self.snaps if s["week"] != 6]
        with self.assertRaisesRegex(ValueError, "week 6"):
            self.build()


if __name__ == "__main__":
    unittest.main()
