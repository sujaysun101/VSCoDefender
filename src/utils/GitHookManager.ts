import * as vscode from 'vscode';

export class GitHookManager {
    private workspaceFolder: string;

    constructor(workspaceFolder: string) {
        this.workspaceFolder = workspaceFolder;
    }

    async installPreCommitHook(): Promise<boolean> {
        try {
            const hookContent = this.generatePreCommitHook();
            const hookPath = `${this.workspaceFolder}/.git/hooks/pre-commit`;
            
            // Check if .git directory exists
            const gitDir = `${this.workspaceFolder}/.git`;
            try {
                await vscode.workspace.fs.stat(vscode.Uri.file(gitDir));
            } catch {
                vscode.window.showWarningMessage('Not a git repository. Cannot install git hooks.');
                return false;
            }

            // Write the hook file
            await vscode.workspace.fs.writeFile(
                vscode.Uri.file(hookPath),
                Buffer.from(hookContent, 'utf8')
            );

            // Make it executable (Windows doesn't need this, but it's good practice)
            // Note: VS Code API doesn't provide chmod, so we'll use a terminal command
            const terminal = vscode.window.createTerminal('Security Whisperer');
            terminal.sendText(`chmod +x "${hookPath}"`);
            terminal.dispose();

            return true;
        } catch (error) {
            console.error('Failed to install pre-commit hook:', error);
            return false;
        }
    }

    private generatePreCommitHook(): string {
        return `#!/bin/sh
# Security Whisperer Pre-commit Hook
# This hook scans staged files for secrets before allowing commits

echo "🛡️ Security Whisperer: Scanning staged files for secrets..."

# Get the list of staged files
STAGED_FILES=$(git diff --cached --name-only --diff-filter=ACM)

if [ -z "$STAGED_FILES" ]; then
    echo "No staged files to scan."
    exit 0
fi

# Create a temporary directory for scanning
TEMP_DIR=$(mktemp -d)
trap "rm -rf $TEMP_DIR" EXIT

# Extract staged files to temp directory
for FILE in $STAGED_FILES; do
    mkdir -p "$TEMP_DIR/$(dirname "$FILE")"
    git show ":$FILE" > "$TEMP_DIR/$FILE" 2>/dev/null || true
done

# Run security scan using VS Code extension
# Note: This would need to be implemented as a CLI tool or use VS Code's command line interface
echo "Scanning $TEMP_DIR for secrets..."

# Basic regex patterns for common secrets (simplified version)
SECRET_PATTERNS=(
    "AKIA[0-9A-Z]{16}"  # AWS Access Key
    "ghp_[A-Za-z0-9]{36}"  # GitHub Token
    "sk-[A-Za-z0-9]{48}"  # OpenAI API Key
    "xoxb-[0-9]{11}-[0-9]{11}-[A-Za-z0-9]{24}"  # Slack Bot Token
)

SECRETS_FOUND=0

for FILE in $STAGED_FILES; do
    if [ -f "$TEMP_DIR/$FILE" ]; then
        for PATTERN in "\${SECRET_PATTERNS[@]}"; do
            if grep -qE "$PATTERN" "$TEMP_DIR/$FILE"; then
                echo "❌ Potential secret found in $FILE"
                echo "   Pattern: $PATTERN"
                SECRETS_FOUND=1
            fi
        done
    fi
done

if [ $SECRETS_FOUND -eq 1 ]; then
    echo ""
    echo "🚨 COMMIT BLOCKED: Potential secrets detected in staged files!"
    echo "Please review and remove any hardcoded secrets before committing."
    echo "Use environment variables or secret management services instead."
    echo ""
    echo "To bypass this check (NOT RECOMMENDED), use: git commit --no-verify"
    exit 1
fi

echo "✅ No secrets detected. Commit allowed."
exit 0
`;
    }

    async installPrePushHook(): Promise<boolean> {
        try {
            const hookContent = this.generatePrePushHook();
            const hookPath = `${this.workspaceFolder}/.git/hooks/pre-push`;
            
            await vscode.workspace.fs.writeFile(
                vscode.Uri.file(hookPath),
                Buffer.from(hookContent, 'utf8')
            );

            return true;
        } catch (error) {
            console.error('Failed to install pre-push hook:', error);
            return false;
        }
    }

    private generatePrePushHook(): string {
        return `#!/bin/sh
# Security Whisperer Pre-push Hook
# Additional security check before pushing to remote

echo "🛡️ Security Whisperer: Final security check before push..."

# Check for common secret patterns in recent commits
RECENT_COMMITS=$(git log --oneline -10 --pretty=format:"%H")

for COMMIT in $RECENT_COMMITS; do
    COMMIT_DIFF=$(git show --name-only --pretty="" $COMMIT)
    
    # Check if any files in this commit might contain secrets
    for FILE in $COMMIT_DIFF; do
        if [ -f "$FILE" ]; then
            # Quick entropy check for potential secrets
            HIGH_ENTROPY_STRINGS=$(grep -oE '[A-Za-z0-9+/=]{32,}' "$FILE" 2>/dev/null | head -5)
            if [ ! -z "$HIGH_ENTROPY_STRINGS" ]; then
                echo "⚠️  High entropy strings found in $FILE (commit $COMMIT)"
            fi
        fi
    done
done

echo "✅ Pre-push security checks completed."
exit 0
`;
    }

    async uninstallHooks(): Promise<void> {
        try {
            const preCommitPath = `${this.workspaceFolder}/.git/hooks/pre-commit`;
            const prePushPath = `${this.workspaceFolder}/.git/hooks/pre-push`;
            
            try {
                await vscode.workspace.fs.delete(vscode.Uri.file(preCommitPath));
            } catch {
                // Hook doesn't exist, that's fine
            }
            
            try {
                await vscode.workspace.fs.delete(vscode.Uri.file(prePushPath));
            } catch {
                // Hook doesn't exist, that's fine
            }
            
            vscode.window.showInformationMessage('Security Whisperer git hooks uninstalled.');
        } catch (error) {
            console.error('Failed to uninstall hooks:', error);
        }
    }
}
