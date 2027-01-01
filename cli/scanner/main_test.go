package main

import (
	"strings"
	"testing"
)

func TestScanContentRedactsSecrets(t *testing.T) {
	// Synthesize tokens at runtime so literal secret scanners never trip on tests.
	fakeAWS := "AKIA" + strings.Repeat("1234", 4)
	fakeGH := "ghp_" + strings.Repeat("ab", 12)
	sample := "const a = \"" + fakeAWS + "\";\nconst b = \"" + fakeGH + "\";\nconst safe = \"hello\";\n"

	hits := scanContent(sample)
	if len(hits) != 2 {
		t.Fatalf("expected 2 findings, got %d: %+v", len(hits), hits)
	}
	if strings.Contains(hits[0].Redacted, fakeAWS) || strings.Contains(hits[1].Redacted, fakeGH) {
		t.Fatalf("redacted output leaked raw token: %+v", hits)
	}
	if shannonEntropy("aaaa") != 0 {
		t.Fatalf("expected 0 entropy for constant string")
	}
}
