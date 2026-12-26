
"""Security scan finding severity ordering."""
SEVERITY={"critical":0,"high":1,"medium":2,"low":3}
def order_findings(findings):
    for f in findings:
        if f["severity"] not in SEVERITY: raise ValueError(f"unknown severity: {f['severity']}")
    return sorted(findings, key=lambda f: SEVERITY[f["severity"]])
def counts(findings):
    out={}
    for f in findings: out[f["severity"]]=out.get(f["severity"],0)+1
    return out
