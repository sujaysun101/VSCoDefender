#!/usr/bin/env node
// CLI leveraging shared patterns for external (CI/local) scanning without VS Code APIs.
const fs = require('fs');
const path = require('path');
const { defaultPatterns } = require('../dist/detectors/patterns');

const ignoredDirs = new Set(['node_modules','dist','.git','out']);
let findings = [];

function walk(dir){
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})){
    if (ignoredDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full); else scan(full);
  }
}
function scan(file){
  try { const text = fs.readFileSync(file,'utf8');
    for (const p of defaultPatterns){
      const matches = text.match(p.regex); if(matches){findings.push({file, rule:p.name, count:matches.length, sample:matches[0]});}
    }
  } catch(e){ /* ignore */ }
}

walk(process.cwd());
if(findings.length){
  console.error('Detected potential secrets:');
  for(const f of findings){
    console.error(` - ${f.rule} in ${f.file} (count=${f.count} sample=${f.sample})`);
  }
  process.exit(2);
} else {
  console.log('No secrets detected.');
}
