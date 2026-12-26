"""Finding age report: days open by severity."""
from dataclasses import dataclass
from datetime import date

SEVERITIES = ("critical", "high", "medium", "low")

@dataclass
class Finding:
    cve: str
    severity: str
    opened_on: date
    closed_on: date = None

def days_open(finding, today):
    end = finding.closed_on or today
    return (end - finding.opened_on).days

def age_report(findings, today):
    """Open findings grouped by severity with max/average age in days."""
    report = {}
    for sev in SEVERITIES:
        ages = [days_open(f, today) for f in findings if f.severity == sev and f.closed_on is None]
        if ages:
            report[sev] = {"count": len(ages), "max_days": max(ages), "avg_days": round(sum(ages) / len(ages), 1)}
    return report

def stale_findings(findings, today, threshold_days=90):
    stale = [f for f in findings if f.closed_on is None and days_open(f, today) >= threshold_days]
    return sorted(stale, key=lambda f: -days_open(f, today))
