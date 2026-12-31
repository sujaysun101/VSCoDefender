import * as vscode from 'vscode';
import { 
    SecretFinding, 
    ExtensionFinding, 
    SecurityReport, 
    SecuritySummary, 
    IgnoredSecret,
    Severity 
} from '../types/SecurityTypes';
import { createHash, randomUUID } from 'crypto';

export class SecurityReportManager {
    private context: vscode.ExtensionContext;
    private diagnosticCollection: vscode.DiagnosticCollection;
    private currentSecrets: SecretFinding[] = [];
    private currentExtensions: ExtensionFinding[] = [];
    private ignoredSecrets: IgnoredSecret[] = [];
    private findingsChangeEmitter = new vscode.EventEmitter<void>();
    
    public readonly onFindingsChanged = this.findingsChangeEmitter.event;

    constructor(context: vscode.ExtensionContext) {
        this.context = context;
        this.diagnosticCollection = vscode.languages.createDiagnosticCollection('security-whisperer');
        this.loadIgnoredSecrets();
    }

    async updateSecretFindings(secrets: SecretFinding[]): Promise<void> {
        // Filter out ignored secrets
        this.currentSecrets = secrets.filter(secret => !this.isSecretIgnored(secret));
        
        // Store findings
        await this.context.globalState.update('security-whisperer.secrets', this.currentSecrets);
        
        // Update diagnostics
        this.updateDiagnostics();
        
        // Notify listeners
        this.findingsChangeEmitter.fire();
    }

    async updateExtensionFindings(extensions: ExtensionFinding[]): Promise<void> {
        this.currentExtensions = extensions;
        
        // Store findings
        await this.context.globalState.update('security-whisperer.extensions', this.currentExtensions);
        
        // Notify listeners
        this.findingsChangeEmitter.fire();
    }

    async updateDocumentSecrets(filePath: string, secrets: SecretFinding[]): Promise<void> {
        // Remove existing secrets for this document
        this.currentSecrets = this.currentSecrets.filter(s => s.filePath !== filePath);
        
        // Add new secrets (filtered)
        const filteredSecrets = secrets.filter(secret => !this.isSecretIgnored(secret));
        this.currentSecrets.push(...filteredSecrets);
        
        // Update storage
        await this.context.globalState.update('security-whisperer.secrets', this.currentSecrets);
        
        // Update diagnostics for this file
        this.updateFileDiagnostics(filePath, filteredSecrets);
        
        // Notify listeners
        this.findingsChangeEmitter.fire();
    }

    async addIgnoredSecret(filePath: string, secretValue: string, range: vscode.Range, reason?: string): Promise<void> {
        const secretHash = this.hashSecret(secretValue);
        
        const ignoredSecret: IgnoredSecret = {
            filePath,
            secretHash,
            range,
            reason,
            timestamp: new Date()
        };
        
        this.ignoredSecrets.push(ignoredSecret);
        
        // Remove from current findings
        this.currentSecrets = this.currentSecrets.filter(s => 
            !(s.filePath === filePath && this.hashSecret(s.value) === secretHash)
        );
        
        // Update storage
        await this.context.globalState.update('security-whisperer.ignoredSecrets', this.ignoredSecrets);
        await this.context.globalState.update('security-whisperer.secrets', this.currentSecrets);
        
        // Update diagnostics
        this.updateDiagnostics();
        
        // Notify listeners
        this.findingsChangeEmitter.fire();
    }

    async removeIgnoredSecret(ignoredSecret: IgnoredSecret): Promise<void> {
        this.ignoredSecrets = this.ignoredSecrets.filter(s => 
            !(s.filePath === ignoredSecret.filePath && s.secretHash === ignoredSecret.secretHash)
        );
        
        await this.context.globalState.update('security-whisperer.ignoredSecrets', this.ignoredSecrets);
        
        // Re-scan the file to pick up the previously ignored secret
        // This would trigger through the normal scanning process
        
        this.findingsChangeEmitter.fire();
    }

    generateReport(): SecurityReport {
        const summary = this.generateSummary();
        
        return {
            id: randomUUID(),
            timestamp: new Date(),
            secrets: [...this.currentSecrets],
            extensions: [...this.currentExtensions],
            summary
        };
    }

    private generateSummary(): SecuritySummary {
        const totalSecrets = this.currentSecrets.length;
        const criticalSecrets = this.currentSecrets.filter(s => 
            s.severity === Severity.CRITICAL || s.severity === Severity.HIGH
        ).length;
        
        const riskyExtensions = this.currentExtensions.filter(e => e.riskScore >= 5).length;
        
        // Calculate overall risk score (0-10)
        let overallRisk = 0;
        if (criticalSecrets > 0) overallRisk += Math.min(5, criticalSecrets);
        if (riskyExtensions > 0) overallRisk += Math.min(3, riskyExtensions);
        if (totalSecrets > criticalSecrets) overallRisk += Math.min(2, totalSecrets - criticalSecrets);
        
        const recommendations = this.generateRecommendations();
        
        return {
            totalSecrets,
            criticalSecrets,
            riskyExtensions,
            overallRiskScore: Math.min(10, overallRisk),
            recommendations
        };
    }

    private generateRecommendations(): string[] {
        const recommendations: string[] = [];
        
        if (this.currentSecrets.length > 0) {
            recommendations.push('🔑 Replace hardcoded secrets with environment variables');
            
            const criticalSecrets = this.currentSecrets.filter(s => s.severity === Severity.CRITICAL);
            if (criticalSecrets.length > 0) {
                recommendations.push('🚨 Rotate exposed critical secrets immediately');
            }
            
            recommendations.push('📝 Add .env files to .gitignore');
            recommendations.push('🛡️ Use secret management services (AWS Secrets Manager, Azure Key Vault, etc.)');
        }
        
        if (this.currentExtensions.some(e => e.riskScore >= 7)) {
            recommendations.push('⚠️ Review high-risk extensions for necessity');
            recommendations.push('📊 Audit extension permissions and network access');
        }
        
        if (this.currentExtensions.some(e => e.riskScore >= 5)) {
            recommendations.push('🔍 Monitor extension behavior for suspicious activity');
        }
        
        // General recommendations
        if (recommendations.length === 0) {
            recommendations.push('✅ No immediate security issues detected');
            recommendations.push('🔄 Run regular security scans');
        }
        
        return recommendations;
    }

    getAllFindings(): { secrets: SecretFinding[]; extensions: ExtensionFinding[] } {
        return {
            secrets: [...this.currentSecrets],
            extensions: [...this.currentExtensions]
        };
    }

    getSecretsForFile(filePath: string): SecretFinding[] {
        return this.currentSecrets.filter(s => s.filePath === filePath);
    }

    getIgnoredSecrets(): IgnoredSecret[] {
        return [...this.ignoredSecrets];
    }

    private isSecretIgnored(secret: SecretFinding): boolean {
        const secretHash = this.hashSecret(secret.value);
        return this.ignoredSecrets.some(ignored => 
            ignored.filePath === secret.filePath && ignored.secretHash === secretHash
        );
    }

    private hashSecret(value: string): string {
        return createHash('sha256').update(value).digest('hex');
    }

    private loadIgnoredSecrets(): void {
        const stored = this.context.globalState.get<IgnoredSecret[]>('security-whisperer.ignoredSecrets', []);
        this.ignoredSecrets = Array.isArray(stored) ? stored : [];

        // Also load existing findings
        const storedSecrets = this.context.globalState.get<SecretFinding[]>('security-whisperer.secrets', []);
        const storedExtensions = this.context.globalState.get<ExtensionFinding[]>('security-whisperer.extensions', []);

        this.currentSecrets = Array.isArray(storedSecrets) ? storedSecrets : [];
        this.currentExtensions = Array.isArray(storedExtensions) ? storedExtensions : [];
    }

    private updateDiagnostics(): void {
        const diagnostics = new Map<string, vscode.Diagnostic[]>();
        
        // Group secrets by file
        const secretsByFile = new Map<string, SecretFinding[]>();
        for (const secret of this.currentSecrets) {
            if (!secretsByFile.has(secret.filePath)) {
                secretsByFile.set(secret.filePath, []);
            }
            secretsByFile.get(secret.filePath)!.push(secret);
        }
        
        // Create diagnostics for each file
        for (const [filePath, secrets] of secretsByFile) {
            const fileDiagnostics: vscode.Diagnostic[] = [];
            
            for (const secret of secrets) {
                const diagnostic = new vscode.Diagnostic(
                    secret.range,
                    `${secret.rule}: ${secret.type} detected (confidence: ${Math.round(secret.confidence * 100)}%)`,
                    this.severityToDiagnosticSeverity(secret.severity)
                );
                
                diagnostic.source = 'Security Whisperer';
                diagnostic.code = secret.type;
                fileDiagnostics.push(diagnostic);
            }
            
            diagnostics.set(filePath, fileDiagnostics);
        }
        
        // Update VS Code diagnostics
        diagnostics.forEach((diags, filePath) => {
            this.diagnosticCollection.set(vscode.Uri.file(filePath), diags);
        });
    }

    private updateFileDiagnostics(filePath: string, secrets: SecretFinding[]): void {
        const diagnostics: vscode.Diagnostic[] = [];
        
        for (const secret of secrets) {
            const diagnostic = new vscode.Diagnostic(
                secret.range,
                `${secret.rule}: ${secret.type} detected (confidence: ${Math.round(secret.confidence * 100)}%)`,
                this.severityToDiagnosticSeverity(secret.severity)
            );
            
            diagnostic.source = 'Security Whisperer';
            diagnostic.code = secret.type;
            diagnostics.push(diagnostic);
        }
        
        this.diagnosticCollection.set(vscode.Uri.file(filePath), diagnostics);
    }

    private severityToDiagnosticSeverity(severity: Severity): vscode.DiagnosticSeverity {
        switch (severity) {
            case Severity.CRITICAL:
            case Severity.HIGH:
                return vscode.DiagnosticSeverity.Error;
            case Severity.MEDIUM:
                return vscode.DiagnosticSeverity.Warning;
            case Severity.LOW:
                return vscode.DiagnosticSeverity.Information;
            default:
                return vscode.DiagnosticSeverity.Information;
        }
    }

    async exportReport(format: 'json' | 'html' | 'csv' = 'json'): Promise<string> {
        const report = this.generateReport();
        
        switch (format) {
            case 'json':
                return JSON.stringify(report, null, 2);
            
            case 'html':
                return this.generateHtmlReport(report);
            
            case 'csv':
                return this.generateCsvReport(report);
            
            default:
                return JSON.stringify(report, null, 2);
        }
    }

    private generateHtmlReport(report: SecurityReport): string {
        return `
<!DOCTYPE html>
<html>
<head>
    <title>Security Whisperer Report</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .header { background: #f0f0f0; padding: 20px; border-radius: 5px; }
        .summary { margin: 20px 0; }
        .critical { color: #d73a49; }
        .high { color: #f66a0a; }
        .medium { color: #ffd33d; }
        .low { color: #28a745; }
        table { border-collapse: collapse; width: 100%; margin: 20px 0; }
        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
        th { background-color: #f2f2f2; }
    </style>
</head>
<body>
    <div class="header">
        <h1>🛡️ Security Whisperer Report</h1>
        <p>Generated: ${report.timestamp.toISOString()}</p>
        <p>Overall Risk Score: ${report.summary.overallRiskScore}/10</p>
    </div>
    
    <div class="summary">
        <h2>Summary</h2>
        <ul>
            <li>Total Secrets: ${report.summary.totalSecrets}</li>
            <li>Critical Secrets: ${report.summary.criticalSecrets}</li>
            <li>Risky Extensions: ${report.summary.riskyExtensions}</li>
        </ul>
        
        <h3>Recommendations</h3>
        <ul>
            ${report.summary.recommendations.map(r => `<li>${r}</li>`).join('')}
        </ul>
    </div>
    
    <h2>Detected Secrets</h2>
    <table>
        <tr><th>File</th><th>Type</th><th>Severity</th><th>Line</th><th>Rule</th></tr>
        ${report.secrets.map(s => `
            <tr>
                <td>${s.filePath}</td>
                <td>${s.type}</td>
                <td class="${s.severity}">${s.severity}</td>
                <td>${s.line}</td>
                <td>${s.rule}</td>
            </tr>
        `).join('')}
    </table>
    
    <h2>Extension Risks</h2>
    <table>
        <tr><th>Extension</th><th>Risk Score</th><th>Version</th><th>Risk Factors</th></tr>
        ${report.extensions.map(e => `
            <tr>
                <td>${e.displayName}</td>
                <td>${e.riskScore}/10</td>
                <td>${e.version}</td>
                <td>${e.riskFactors.length} factors</td>
            </tr>
        `).join('')}
    </table>
</body>
</html>`;
    }

    private generateCsvReport(report: SecurityReport): string {
        let csv = 'Type,File,Line,Severity,Rule,Value\n';
        
        for (const secret of report.secrets) {
            csv += `Secret,"${secret.filePath}",${secret.line},"${secret.severity}","${secret.rule}","${secret.type}"\n`;
        }
        
        for (const ext of report.extensions) {
            csv += `Extension,"${ext.displayName}",,"${ext.riskScore}/10","Extension Risk","${ext.extensionId}"\n`;
        }
        
        return csv;
    }
}
