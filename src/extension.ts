import * as vscode from 'vscode';
import { SecurityWhispererProvider } from './providers/SecurityWhispererProvider';
import { SecretDetector } from './detectors/SecretDetector';
import { ExtensionScanner } from './scanners/ExtensionScanner';
import { WorkspaceScanner } from './scanners/WorkspaceScanner';
import { SecurityDashboard } from './dashboard/SecurityDashboard';
import { AutoFixer } from './fixers/AutoFixer';
import { SecurityReportManager } from './managers/SecurityReportManager';
import { GitIntegration } from './integrations/GitIntegration';
import { logger } from './utils/SecurityLogger';

export function activate(context: vscode.ExtensionContext) {
    logger.info('Security Whisperer is now active!');

    // Initialize core components
    const secretDetector = new SecretDetector();
    // Pass secretDetector so extension code can also be scanned for embedded secrets
    const extensionScanner = new ExtensionScanner(secretDetector);
    const workspaceScanner = new WorkspaceScanner(secretDetector);
    const autoFixer = new AutoFixer();
    const reportManager = new SecurityReportManager(context);
    const securityDashboard = new SecurityDashboard(context, reportManager);

    // Initialize git integration if workspace exists
    let gitIntegration: GitIntegration | undefined;
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (workspaceFolder) {
        gitIntegration = new GitIntegration(
            workspaceFolder.uri.fsPath,
            workspaceScanner,
            reportManager
        );
    }

    // Register providers
    const securityProvider = new SecurityWhispererProvider(context, reportManager);
    vscode.window.createTreeView('security-whisperer.securityView', {
        treeDataProvider: securityProvider,
        showCollapseAll: true
    });

    // Register commands
    const commands = [
        vscode.commands.registerCommand('security-whisperer.scanWorkspace', async () => {
            await scanWorkspace(workspaceScanner, reportManager);
        }),

        vscode.commands.registerCommand('security-whisperer.scanExtensions', async () => {
            await scanExtensions(extensionScanner, reportManager);
        }),

        vscode.commands.registerCommand('security-whisperer.openDashboard', () => {
            securityDashboard.show();
        }),

        vscode.commands.registerCommand('security-whisperer.fixSecret', async (uri?: vscode.Uri, range?: vscode.Range) => {
            await fixSecret(autoFixer, uri, range);
        }),

        vscode.commands.registerCommand('security-whisperer.ignoreSecret', async (uri?: vscode.Uri, range?: vscode.Range) => {
            await ignoreSecret(reportManager, uri, range);
        }),

        vscode.commands.registerCommand('security-whisperer.setupGitHooks', async () => {
            if (gitIntegration) {
                await gitIntegration.setupGitHooks();
            } else {
                vscode.window.showErrorMessage('No workspace folder found for git hooks setup');
            }
        }),

        vscode.commands.registerCommand('security-whisperer.removeGitHooks', async () => {
            if (gitIntegration) {
                await gitIntegration.removeGitHooks();
            }
        }),

        vscode.commands.registerCommand('security-whisperer.showLogs', () => {
            logger.show();
        })
    ];

    // Register event listeners
    const eventListeners = [
        // Real-time scanning on document change
        vscode.workspace.onDidChangeTextDocument(async (event) => {
            const config = vscode.workspace.getConfiguration('security-whisperer');
            if (config.get('enableRealTimeScanning')) {
                await performRealTimeScanning(event, secretDetector, reportManager);
            }
        }),

        // Scan on save
        vscode.workspace.onDidSaveTextDocument(async (document) => {
            const config = vscode.workspace.getConfiguration('security-whisperer');
            if (config.get('scanOnSave')) {
                await scanDocument(document, secretDetector, reportManager);
            }
        }),

        // Monitor extension changes
        vscode.extensions.onDidChange(async () => {
            await scanExtensions(extensionScanner, reportManager);
        })
    ];

    // Add all disposables to context
    context.subscriptions.push(...commands, ...eventListeners);

    // Initial scans
    performInitialScans(extensionScanner, workspaceScanner, reportManager);

    // Setup status bar
    setupStatusBar(context, reportManager);
}

async function scanWorkspace(scanner: WorkspaceScanner, reportManager: SecurityReportManager) {
    vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "Scanning workspace for secrets...",
        cancellable: true
    }, async (progress, token) => {
        try {
            const results = await scanner.scanWorkspace(progress, token);
            await reportManager.updateSecretFindings(results);
            vscode.window.showInformationMessage(`Workspace scan complete. Found ${results.length} potential secrets.`);
        } catch (error) {
            vscode.window.showErrorMessage(`Workspace scan failed: ${error}`);
        }
    });
}

async function scanExtensions(scanner: ExtensionScanner, reportManager: SecurityReportManager) {
    vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "Scanning installed extensions...",
        cancellable: true
    }, async (progress, token) => {
        try {
            const results = await scanner.scanInstalledExtensions(progress, token);
            await reportManager.updateExtensionFindings(results);
            const riskyCount = results.filter(r => r.riskScore >= 5).length;
            vscode.window.showInformationMessage(`Extension scan complete. Found ${riskyCount} high-risk extensions.`);
        } catch (error) {
            vscode.window.showErrorMessage(`Extension scan failed: ${error}`);
        }
    });
}

async function fixSecret(fixer: AutoFixer, uri?: vscode.Uri, range?: vscode.Range) {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showErrorMessage('No active editor found');
        return;
    }

    try {
        const targetRange = range || editor.selection;
        const secretText = editor.document.getText(targetRange);
        const fix = await fixer.generateFix(secretText, editor.document.languageId);
        
        if (fix) {
            await editor.edit(editBuilder => {
                editBuilder.replace(targetRange, fix.replacement);
            });
            
            if (fix.additionalSteps.length > 0) {
                const action = await vscode.window.showInformationMessage(
                    'Secret fixed! Additional steps required.',
                    'Show Steps'
                );
                if (action === 'Show Steps') {
                    vscode.window.showInformationMessage(fix.additionalSteps.join('\n'));
                }
            }
        }
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to fix secret: ${error}`);
    }
}

async function ignoreSecret(reportManager: SecurityReportManager, uri?: vscode.Uri, range?: vscode.Range) {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        return;
    }

    const targetRange = range || editor.selection;
    const secretText = editor.document.getText(targetRange);
    
    await reportManager.addIgnoredSecret(editor.document.uri.fsPath, secretText, targetRange);
    vscode.window.showInformationMessage('Secret added to ignore list');
}

async function performRealTimeScanning(
    event: vscode.TextDocumentChangeEvent,
    detector: SecretDetector,
    reportManager: SecurityReportManager
) {
    if (event.contentChanges.length === 0) return;
    
    const document = event.document;
    const secrets = await detector.scanText(document.getText(), document.uri.fsPath);
    await reportManager.updateDocumentSecrets(document.uri.fsPath, secrets);
}

async function scanDocument(
    document: vscode.TextDocument,
    detector: SecretDetector,
    reportManager: SecurityReportManager
) {
    const secrets = await detector.scanText(document.getText(), document.uri.fsPath);
    await reportManager.updateDocumentSecrets(document.uri.fsPath, secrets);
}

async function performInitialScans(
    extensionScanner: ExtensionScanner,
    workspaceScanner: WorkspaceScanner,
    reportManager: SecurityReportManager
) {
    // Scan extensions in background
    setTimeout(async () => {
        try {
            const extensionResults = await extensionScanner.scanInstalledExtensions();
            await reportManager.updateExtensionFindings(extensionResults);
        } catch (error) {
            console.error('Initial extension scan failed:', error);
        }
    }, 2000);

    // Scan workspace if configured
    const config = vscode.workspace.getConfiguration('security-whisperer');
    if (config.get('scanOnSave')) {
        setTimeout(async () => {
            try {
                const workspaceResults = await workspaceScanner.scanWorkspace();
                await reportManager.updateSecretFindings(workspaceResults);
            } catch (error) {
                console.error('Initial workspace scan failed:', error);
            }
        }, 5000);
    }
}

function setupStatusBar(context: vscode.ExtensionContext, reportManager: SecurityReportManager) {
    const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    statusBarItem.command = 'security-whisperer.openDashboard';
    statusBarItem.text = '$(shield) Security: OK';
    statusBarItem.tooltip = 'Click to open Security Dashboard';
    statusBarItem.show();

    // Update status bar based on current findings
    reportManager.onFindingsChanged(() => {
        const findings = reportManager.getAllFindings();
        const secretCount = findings.secrets.length;
        const riskyExtensions = findings.extensions.filter(e => e.riskScore >= 5).length;
        
        if (secretCount > 0 || riskyExtensions > 0) {
            statusBarItem.text = `$(alert) Security: ${secretCount + riskyExtensions} issues`;
            statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
        } else {
            statusBarItem.text = '$(shield) Security: OK';
            statusBarItem.backgroundColor = undefined;
        }
    });

    context.subscriptions.push(statusBarItem);
}

export function deactivate() {
    console.log('Security Whisperer deactivated');
}
