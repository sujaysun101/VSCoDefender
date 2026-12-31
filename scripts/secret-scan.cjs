#!/usr/bin/env node
// Lightweight CI secret scan leveraging existing regexes (duplicated minimal set)
const fs = require('fs');
const path = require('path');

const patterns = [
  { name: 'AWS Access Key ID', regex: /AKIA[0-9A-Z]{16}/g },
  { name: 'GitHub PAT', regex: /ghp_[A-Za-z0-9]{36}/g },
  { name: 'Stripe Live Key', regex: /sk_live_[A-Za-z0-9]{16,}/g },
  { name: 'Stripe Test Key', regex: /sk_test_[A-Za-z0-9]{16,}/g },
  { name: 'Twilio SID', regex: /AC[a-f0-9]{32}/g },
  { name: 'SendGrid Key', regex: /SG\.[A-Za-z0-9_\-]{16,}\.[A-Za-z0-9_\-]{16,}/g },
  { name: 'Generic API Key', regex: /(?:api[_-]?key|apikey|api[_-]?secret)\s*[:=]\s*["']?([A-Za-z0-9\-_]{20,})["']?/gi },
  { name: 'JWT', regex: /eyJ[A-Za-z0-9_-]*\.eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*/g },
  { name: 'DB URL', regex: /(mongodb|mysql|postgresql|redis|sqlite):\/\/[^\s'"<>]+/g },
  { name: 'RSA Private Key', regex: /-----BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY-----[\s\S]*?-----END\s+(?:RSA\s+)?PRIVATE\s+KEY-----/g }
];

const ignoredDirs = new Set(['node_modules', '.git', 'dist', 'out']);
let findings = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoredDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full); else scanFile(full);
  }
}

function scanFile(file) {
  const text = fs.readFileSync(file, 'utf8');
  for (const p of patterns) {
    const matches = text.match(p.regex);
    if (matches) {
      findings.push({ file, pattern: p.name, samples: matches.slice(0,3) });
    }
  }
}

walk(process.cwd());

function redactSample(sample) {
  const s = String(sample || '');
  if (s.length <= 6) return '***';
  return `${s.slice(0, 4)}****(${s.length} chars)`;
}

if (findings.length) {
  console.error('Secret scan FAILED:');
  for (const f of findings) {
    console.error(` - ${f.pattern} in ${f.file} (match: ${redactSample(f.samples[0])})`);
  }
  process.exit(1);
} else {
  console.log('Secret scan passed: no matches found.');
}
