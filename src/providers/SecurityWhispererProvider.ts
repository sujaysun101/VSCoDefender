import * as vscode from 'vscode';
import { SecurityReportManager } from '../managers/SecurityReportManager';
import { SecretFinding, ExtensionFinding, Severity } from '../types/SecurityTypes';

export class SecurityWhispererProvider implements vscode.TreeDataProvider<SecurityItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<SecurityItem | undefined | null | void>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    constructor(
        private context: vscode.ExtensionContext,
        private reportManager: SecurityReportManager
    ) {
        // Listen for changes in findings
        this.reportManager.onFindingsChanged(() => {
            this.refresh();
        });
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(element: SecurityItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: SecurityItem): Thenable<SecurityItem[]> {
        if (!element) {
            // Root level items
            return Promise.resolve(this.getRootItems());
        } else if (element.contextValue === 'secrets-category') {
            return Promise.resolve(this.getSecretItems());
        } else if (element.contextValue === 'extensions-category') {
            return Promise.resolve(this.getExtensionItems());
        } else if (element.contextValue === 'recommendations-category') {
            return Promise.resolve(this.getRecommendationItems());
        }
        
        return Promise.resolve([]);
    }

    private getRootItems(): SecurityItem[] {
        const findings = this.reportManager.getAllFindings();
        const report = this.reportManager.generateReport();
        
        const items: SecurityItem[] = [];
        
        // Overall status
        const overallRisk = report.summary.overallRiskScore;
        const statusIcon = overallRisk >= 7 ? '🚨' : overallRisk >= 4 ? '⚠️' : '✅';
        const statusText = overallRisk >= 7 ? 'High Risk' : overallRisk >= 4 ? 'Medium Risk' : 'Low Risk';
        
        items.push(new SecurityItem(
            `${statusIcon} Security Status: ${statusText} (${overallRisk}/10)`,
            vscode.TreeItemCollapsibleState.None,
            'status',
            overallRisk >= 7 ? 'error' : overallRisk >= 4 ? 'warning' : 'success'
        ));

        // Secrets category
        const secretCount = findings.secrets.length;
        const criticalSecrets = findings.secrets.filter(s => s.severity === Severity.CRITICAL || s.severity === Severity.HIGH).length;
        const secretIcon = criticalSecrets > 0 ? '🔴' : secretCount > 0 ? '🟡' : '🟢';
        
        items.push(new SecurityItem(
            `${secretIcon} Secrets (${secretCount})`,
            secretCount > 0 ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed,
            'secrets-category',
            secretCount > 0 ? 'warning' : 'success'
        ));

        // Extensions category
        const riskyExtensions = findings.extensions.filter(e => e.riskScore >= 5).length;
        const extensionIcon = riskyExtensions > 0 ? '🟡' : '🟢';
        
        items.push(new SecurityItem(
            `${extensionIcon} Extensions (${riskyExtensions} risky)`,
            riskyExtensions > 0 ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed,
            'extensions-category',
            riskyExtensions > 0 ? 'warning' : 'success'
        ));

        // Recommendations category
        const recommendationCount = report.summary.recommendations.length;
        items.push(new SecurityItem(
            `💡 Recommendations (${recommendationCount})`,
            recommendationCount > 0 ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None,
            'recommendations-category',
            'info'
        ));

        return items;
    }

    private getSecretItems(): SecurityItem[] {
        const secrets = this.reportManager.getAllFindings().secrets;
        
        if (secrets.length === 0) {
            return [new SecurityItem('No secrets detected', vscode.TreeItemCollapsibleState.None, 'no-secrets', 'success')];
        }

        // Group by file
        const secretsByFile = new Map<string, SecretFinding[]>();
        for (const secret of secrets) {
            const fileName = this.getFileName(secret.filePath);
            if (!secretsByFile.has(fileName)) {
                secretsByFile.set(fileName, []);
            }
            secretsByFile.get(fileName)!.push(secret);
        }

        const items: SecurityItem[] = [];
        for (const [fileName, fileSecrets] of secretsByFile) {
            const criticalCount = fileSecrets.filter(s => s.severity === Severity.CRITICAL || s.severity === Severity.HIGH).length;
            const icon = criticalCount > 0 ? '🔴' : '🟡';
            
            const fileItem = new SecurityItem(
                `${icon} ${fileName} (${fileSecrets.length})`,
                vscode.TreeItemCollapsibleState.Expanded,
                'file-secrets',
                criticalCount > 0 ? 'error' : 'warning'
            );
            fileItem.description = fileSecrets[0].filePath;
            
            items.push(fileItem);

            // Add individual secrets
            for (const secret of fileSecrets.slice(0, 5)) { // Limit to 5 per file
                const severityIcon = this.getSeverityIcon(secret.severity);
                const secretItem = new SecurityItem(
                    `${severityIcon} ${secret.type} (line ${secret.line})`,
                    vscode.TreeItemCollapsibleState.None,
                    'secret-finding',
                    this.getSeverityTheme(secret.severity)
                );
                secretItem.description = `${Math.round(secret.confidence * 100)}% confidence`;
                secretItem.tooltip = `${secret.rule}\nConfidence: ${Math.round(secret.confidence * 100)}%\nContext: ${secret.context.substring(0, 100)}...`;
                
                // Add command to fix or ignore
                secretItem.command = {
                    command: 'security-whisperer.fixSecret',
                    title: 'Fix Secret',
                    arguments: [secret.filePath, secret.range]
                };
                
                items.push(secretItem);
            }
            
            if (fileSecrets.length > 5) {
                items.push(new SecurityItem(
                    `... and ${fileSecrets.length - 5} more`,
                    vscode.TreeItemCollapsibleState.None,
                    'more-secrets',
                    'info'
                ));
            }
        }

        return items;
    }

    private getExtensionItems(): SecurityItem[] {
        const extensions = this.reportManager.getAllFindings().extensions;
        const riskyExtensions = extensions.filter(e => e.riskScore >= 5);
        
        if (riskyExtensions.length === 0) {
            return [new SecurityItem('No risky extensions detected', vscode.TreeItemCollapsibleState.None, 'no-risky-extensions', 'success')];
        }

        return riskyExtensions.slice(0, 10).map(ext => {
            const riskIcon = ext.riskScore >= 8 ? '🔴' : ext.riskScore >= 6 ? '🟡' : '🟠';
            const item = new SecurityItem(
                `${riskIcon} ${ext.displayName}`,
                vscode.TreeItemCollapsibleState.None,
                'risky-extension',
                ext.riskScore >= 8 ? 'error' : 'warning'
            );
            item.description = `Risk: ${ext.riskScore}/10`;
            item.tooltip = `${ext.extensionId}\nVersion: ${ext.version}\nRisk Score: ${ext.riskScore}/10\nRisk Factors: ${ext.riskFactors.length}`;
            
            return item;
        });
    }

    private getRecommendationItems(): SecurityItem[] {
        const report = this.reportManager.generateReport();
        
        return report.summary.recommendations.map(recommendation => {
            const item = new SecurityItem(
                recommendation,
                vscode.TreeItemCollapsibleState.None,
                'recommendation',
                'info'
            );
            return item;
        });
    }

    private getFileName(filePath: string): string {
        const parts = filePath.split(/[/\\]/);
        return parts[parts.length - 1];
    }

    private getSeverityIcon(severity: Severity): string {
        switch (severity) {
            case Severity.CRITICAL: return '🚨';
            case Severity.HIGH: return '🔴';
            case Severity.MEDIUM: return '🟡';
            case Severity.LOW: return '🟢';
            default: return '⚪';
        }
    }

    private getSeverityTheme(severity: Severity): string {
        switch (severity) {
            case Severity.CRITICAL:
            case Severity.HIGH:
                return 'error';
            case Severity.MEDIUM:
                return 'warning';
            case Severity.LOW:
                return 'info';
            default:
                return 'info';
        }
    }
}

class SecurityItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState,
        public readonly contextValue: string,
        public readonly iconTheme?: string
    ) {
        super(label, collapsibleState);
        this.contextValue = contextValue;
        
        // Set icon based on theme
        if (iconTheme) {
            switch (iconTheme) {
                case 'error':
                    this.iconPath = new vscode.ThemeIcon('error', new vscode.ThemeColor('errorForeground'));
                    break;
                case 'warning':
                    this.iconPath = new vscode.ThemeIcon('warning', new vscode.ThemeColor('warningForeground'));
                    break;
                case 'success':
                    this.iconPath = new vscode.ThemeIcon('check', new vscode.ThemeColor('foreground'));
                    break;
                case 'info':
                    this.iconPath = new vscode.ThemeIcon('info', new vscode.ThemeColor('foreground'));
                    break;
            }
        }
    }
}
