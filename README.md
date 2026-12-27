# VSCoDefender

A VS Code extension that scans code for risky patterns and flags them in the editor.

## What it does
- Scans code for secret like patterns, such as API keys and tokens, and flags them in the editor
- Checks installed extensions and the workspace for risky patterns
- Offers fix suggestions for flagged secrets, such as moving a value into an environment variable
- Includes a dashboard view and git hook support in the extension code

## Who it is for
Developers who want an extra check for secrets and risky patterns before code is shared or committed.

## Status
In development. Not deployed yet, so there is no live demo. Not published to the VS Code Marketplace yet; publishing is a release step still to do.

## Tech stack
TypeScript VS Code extension, built with webpack. Scanning is pattern based only and uses no AI. A CI workflow is present under .github.

## Getting started
Install dependencies and compile the extension:

```sh
npm install
npm run compile
```
