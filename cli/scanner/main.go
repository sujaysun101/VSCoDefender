package main

import (
	"fmt"
	"math"
	"os"
	"regexp"
	"strings"
)

type Finding struct {
	Line     int    `json:"line"`
	RuleID   string `json:"rule_id"`
	Severity string `json:"severity"`
	Redacted string `json:"redacted"`
}

var secretRules = []struct {
	RuleID   string
	Severity string
	Re       *regexp.Regexp
}{
	{"AWS_ACCESS_KEY", "high", regexp.MustCompile(`AKIA[0-9A-Z]{16}`)},
	{"GITHUB_TOKEN", "high", regexp.MustCompile(`gh[pousr]_[A-Za-z0-9]{20,}`)},
	{"PRIVATE_KEY_HEADER", "critical", regexp.MustCompile(`-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----`)},
}

func shannonEntropy(s string) float64 {
	if len(s) == 0 {
		return 0
	}
	freq := make(map[rune]float64)
	for _, r := range s {
		freq[r]++
	}
	n := float64(len([]rune(s)))
	var h float64
	for _, c := range freq {
		p := c / n
		h -= p * math.Log2(p)
	}
	return h
}

func redact(match string) string {
	if len(match) <= 8 {
		return "[REDACTED]"
	}
	return match[:4] + "..." + match[len(match)-2:]
}

func scanContent(text string) []Finding {
	findings := make([]Finding, 0)
	lines := strings.Split(text, "\n")
	for idx, line := range lines {
		for _, rule := range secretRules {
			if m := rule.Re.FindString(line); m != "" {
				findings = append(findings, Finding{
					Line:     idx + 1,
					RuleID:   rule.RuleID,
					Severity: rule.Severity,
					Redacted: redact(m),
				})
			}
		}
	}
	return findings
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: vscodefender-scan <file>")
		os.Exit(2)
	}
	data, err := os.ReadFile(os.Args[1])
	if err != nil {
		fmt.Fprintf(os.Stderr, "read error: %v\n", err)
		os.Exit(2)
	}
	hits := scanContent(string(data))
	for _, h := range hits {
		fmt.Printf("%s:%d [%s] %s (%s)\n", os.Args[1], h.Line, h.Severity, h.RuleID, h.Redacted)
	}
	if len(hits) > 0 {
		os.Exit(1)
	}
}
