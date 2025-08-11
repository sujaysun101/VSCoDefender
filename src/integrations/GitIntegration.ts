import * as vscode from 'vscode';
import { GitHookManager } from '../utils/GitHookManager';
import { WorkspaceScanner } from '../scanners/WorkspaceScanner';
import { SecurityReportManager } from '../managers/SecurityReportManager';
import { logger } from '../utils/SecurityLogger';

export class GitIntegration {
    private gitHookManager: GitHookManager;
    private workspaceScanner: WorkspaceScanner;
    private reportManager: SecurityReportManager;

    constructor(
        workspaceFolder: string,
        workspaceScanner: WorkspaceScanner,
        reportManager: SecurityReportManager
    ) {
        this.gitHookManager = new GitHookManager(workspaceFolder);
        this.workspaceScanner = workspaceScanner;
        this.reportManager = reportManager;
    }

    async setupGitHooks(): Promise<void> {
        const config = vscode.workspace.getConfiguration('security-whisperer');
        const enableGitHooks = config.get('enableGitHooks', true);

        if (!enableGitHooks) {
            return;
        }

        try {
            const preCommitInstalled = await this.gitHookManager.installPreCommitHook();
            const prePushInstalled = await this.gitHookManager.installPrePushHook();

            if (preCommitInstalled && prePushInstalled) {
                vscode.window.showInformationMessage(
                    '🛡️ Security Whisperer git hooks installed successfully!'
                );
                logger.info('Git hooks installed successfully');
            } else {
                vscode.window.showWarningMessage(
                    'Some git hooks failed to install. Check if this is a git repository.'
                );
            }
        } catch (error) {
            logger.error('Failed to setup git hooks', error as Error);
            vscode.window.showErrorMessage('Failed to setup git hooks');
        }
    }

    async scanStagedFiles(): Promise<boolean> {
        try {
            logger.info('Scanning staged files for secrets...');
            const stagedSecrets = await this.workspaceScanner.scanStagedFiles();
            
            if (stagedSecrets.length > 0) {
                const criticalSecrets = stagedSecrets.filter(s => 
                    s.severity === 'critical' || s.severity === 'high'
                );

                const message = `🚨 Found ${stagedSecrets.length} potential secrets in staged files (${criticalSecrets.length} critical)`;
                
                const action = await vscode.window.showWarningMessage(
                    message,
                    'View Details',
                    'Commit Anyway',
                    'Cancel Commit'
                );

                switch (action) {
                    case 'View Details':
                        await vscode.commands.executeCommand('security-whisperer.openDashboard');
                        return false; // Block commit
                    
                    case 'Commit Anyway':
                        logger.warn('User chose to commit despite secrets being detected');
                        return true; // Allow commit
                    
                    default:
                        return false; // Block commit
                }
            }

            logger.info('No secrets found in staged files');
            return true; // Allow commit
        } catch (error) {
            logger.error('Error scanning staged files', error as Error);
            // On error, allow commit to not break the workflow
            return true;
        }
    }

    async removeGitHooks(): Promise<void> {
        try {
            await this.gitHookManager.uninstallHooks();
            logger.info('Git hooks removed successfully');
        } catch (error) {
            logger.error('Failed to remove git hooks', error as Error);
        }
    }
}
