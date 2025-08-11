import * as vscode from 'vscode';
import { SecurityReportManager } from '../managers/SecurityReportManager';

export class SecurityDashboard {
    private panel: vscode.WebviewPanel | undefined;
    private context: vscode.ExtensionContext;
    private reportManager: SecurityReportManager;

    constructor(context: vscode.ExtensionContext, reportManager: SecurityReportManager) {
        this.context = context;
        this.reportManager = reportManager;
    }

    public show() {
        if (this.panel) {
            this.panel.reveal(vscode.ViewColumn.One);
            return;
        }

        this.panel = vscode.window.createWebviewPanel(
            'securityDashboard',
            '🛡️ Security Dashboard',
            vscode.ViewColumn.One,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [vscode.Uri.file(this.context.extensionPath)]
            }
        );

        this.panel.iconPath = {
            light: vscode.Uri.file(this.context.asAbsolutePath('resources/shield-light.svg')),
            dark: vscode.Uri.file(this.context.asAbsolutePath('resources/shield-dark.svg'))
        };

        this.panel.webview.html = this.getWebviewContent();

        // Handle messages from webview
        this.panel.webview.onDidReceiveMessage(async (message) => {
            await this.handleWebviewMessage(message);
        });

        // Update content when findings change
        this.reportManager.onFindingsChanged(() => {
            if (this.panel) {
                this.updateDashboard();
            }
        });

        this.panel.onDidDispose(() => {
            this.panel = undefined;
        });
    }

    private async handleWebviewMessage(message: any) {
        switch (message.command) {
            case 'scanWorkspace':
                await vscode.commands.executeCommand('security-whisperer.scanWorkspace');
                // Update dashboard after scan completes
                setTimeout(() => this.updateDashboard(), 1000);
                break;
                
            case 'scanExtensions':
                await vscode.commands.executeCommand('security-whisperer.scanExtensions');
                // Update dashboard after scan completes
                setTimeout(() => this.updateDashboard(), 1000);
                break;
                
            case 'fixSecret':
                await vscode.commands.executeCommand('security-whisperer.fixSecret', 
                    vscode.Uri.file(message.filePath), 
                    new vscode.Range(message.line - 1, message.column - 1, message.line - 1, message.column + message.length - 1)
                );
                // Update dashboard after fix
                setTimeout(() => this.updateDashboard(), 500);
                break;
                
            case 'ignoreSecret':
                await vscode.commands.executeCommand('security-whisperer.ignoreSecret',
                    vscode.Uri.file(message.filePath),
                    new vscode.Range(message.line - 1, message.column - 1, message.line - 1, message.column + message.length - 1)
                );
                // Update dashboard after ignore
                setTimeout(() => this.updateDashboard(), 500);
                break;
                
            case 'openFile':
                const document = await vscode.workspace.openTextDocument(message.filePath);
                const editor = await vscode.window.showTextDocument(document);
                const position = new vscode.Position(message.line - 1, message.column - 1);
                editor.selection = new vscode.Selection(position, position);
                editor.revealRange(new vscode.Range(position, position));
                break;
                
            case 'exportReport':
                await this.exportReport(message.format);
                break;

            case 'showDetails':
                await this.showDetailsPanel(message.details);
                break;

            case 'openLLMChat':
                await this.openLLMChatPanel(message.error);
                break;
        }
    }

    private updateDashboard() {
        if (this.panel) {
            const report = this.reportManager.generateReport();
            this.panel.webview.postMessage({
                command: 'updateData',
                data: report
            });
        }
    }

    private async showDetailsPanel(details: any) {
        // Create a new webview panel for detailed information
        const detailsPanel = vscode.window.createWebviewPanel(
            'securityDetails',
            '🔍 Security Details',
            vscode.ViewColumn.Beside,
            {
                enableScripts: true,
                retainContextWhenHidden: true
            }
        );

        detailsPanel.webview.html = this.getDetailsHtml(details);
    }

    private async exportReport(format: 'json' | 'html' | 'csv') {
        try {
            const reportContent = await this.reportManager.exportReport(format);
            const fileName = `security-report-${new Date().toISOString().split('T')[0]}.${format}`;
            
            const uri = await vscode.window.showSaveDialog({
                defaultUri: vscode.Uri.file(fileName),
                filters: {
                    [format.toUpperCase()]: [format]
                }
            });
            
            if (uri) {
                await vscode.workspace.fs.writeFile(uri, Buffer.from(reportContent, 'utf8'));
                vscode.window.showInformationMessage(`Report exported to ${uri.fsPath}`);
            }
        } catch (error) {
            vscode.window.showErrorMessage(`Failed to export report: ${error}`);
        }
    }

    private getWebviewContent(): string {
        const report = this.reportManager.generateReport();
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Security Dashboard</title>
    <style>
        :root {
            --vscode-foreground: var(--vscode-editor-foreground);
            --vscode-background: var(--vscode-editor-background);
        }
        
        body {
            font-family: var(--vscode-font-family);
            color: var(--vscode-foreground);
            background: var(--vscode-background);
            margin: 0;
            padding: 20px;
            line-height: 1.6;
        }
        
        .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 30px;
            padding-bottom: 20px;
            border-bottom: 1px solid var(--vscode-panel-border);
        }
        
        .risk-score {
            display: flex;
            align-items: center;
            gap: 10px;
        }
        
        .risk-indicator {
            width: 20px;
            height: 20px;
            border-radius: 50%;
            display: inline-block;
        }
        
        .risk-low { background-color: #28a745; }
        .risk-medium { background-color: #ffc107; }
        .risk-high { background-color: #dc3545; }
        
        .summary-cards {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            margin-bottom: 30px;
        }
        
        .card {
            background: var(--vscode-badge-background);
            border: 1px solid var(--vscode-panel-border);
            border-radius: 6px;
            padding: 20px;
            text-align: center;
        }
        
        .card-number {
            font-size: 2em;
            font-weight: bold;
            margin-bottom: 10px;
        }
        
        .card-label {
            color: var(--vscode-descriptionForeground);
            font-size: 0.9em;
        }
        
        .actions {
            display: flex;
            gap: 10px;
            margin-bottom: 30px;
            flex-wrap: wrap;
        }
        
        button {
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none;
            padding: 8px 16px;
            border-radius: 4px;
            cursor: pointer;
            font-size: 14px;
        }
        
        button:hover {
            background: var(--vscode-button-hoverBackground);
        }
        
        .secondary {
            background: var(--vscode-button-secondaryBackground);
            color: var(--vscode-button-secondaryForeground);
        }
        
        .secondary:hover {
            background: var(--vscode-button-secondaryHoverBackground);
        }
        
        .section {
            margin-bottom: 30px;
        }
        
        .section h2 {
            margin-bottom: 15px;
            color: var(--vscode-foreground);
        }
        
        .findings-list {
            background: var(--vscode-input-background);
            border: 1px solid var(--vscode-input-border);
            border-radius: 4px;
            max-height: 400px;
            overflow-y: auto;
        }
        
        .finding-item {
            padding: 12px;
            border-bottom: 1px solid var(--vscode-panel-border);
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        
        .finding-item:last-child {
            border-bottom: none;
        }
        
        .finding-info {
            flex: 1;
        }
        
        .finding-title {
            font-weight: bold;
            margin-bottom: 4px;
        }
        
        .finding-details {
            font-size: 0.9em;
            color: var(--vscode-descriptionForeground);
        }
        
        .finding-actions {
            display: flex;
            gap: 8px;
        }
        
        .finding-actions button {
            padding: 4px 8px;
            font-size: 12px;
        }
        
        .severity-critical { color: #dc3545; }
        .severity-high { color: #fd7e14; }
        .severity-medium { color: #ffc107; }
        .severity-low { color: #28a745; }
        
        .recommendations {
            background: var(--vscode-textBlockQuote-background);
            border-left: 4px solid var(--vscode-textBlockQuote-border);
            padding: 15px;
            margin: 20px 0;
        }
        
        .recommendations ul {
            margin: 0;
            padding-left: 20px;
        }
        
        .empty-state {
            text-align: center;
            padding: 40px;
            color: var(--vscode-descriptionForeground);
        }
        
        .loading {
            display: inline-block;
            width: 20px;
            height: 20px;
            border: 3px solid var(--vscode-progressBar-background);
            border-radius: 50%;
            border-top-color: var(--vscode-button-background);
            animation: spin 1s ease-in-out infinite;
        }
        
        .modal {
            position: fixed; top: 0; left: 0; right: 0; bottom: 0;
            background: rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center; z-index: 9999;
        }
        .modal-content {
            background: var(--vscode-editor-background); color: var(--vscode-editor-foreground);
            border-radius: 8px; box-shadow: 0 2px 16px rgba(0,0,0,0.2); padding: 32px 24px 24px 24px; min-width: 400px; max-width: 600px; position: relative;
        }
        .modal-close { position: absolute; top: 12px; right: 16px; font-size: 18px; cursor: pointer; color: var(--vscode-editor-foreground); }
        .modal-error-box { background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border); border-radius: 4px; padding: 12px; font-family: var(--vscode-editor-font-family); font-size: 13px; margin-bottom: 16px; max-height: 60px; overflow: hidden; white-space: pre-line; }
        .modal-markdown { margin-bottom: 16px; }
        .modal-actions { display: flex; justify-content: flex-start; align-items: center; }
        .ai-btn { background: #007acc; color: #fff; border: none; border-radius: 4px; padding: 8px 18px; font-size: 15px; font-weight: bold; cursor: pointer; }
        .ai-btn:hover { background: #005fa3; }
    </style>
</head>
<body>
    <div class="header">
        <div>
            <h1>🛡️ Security Dashboard</h1>
            <p>Real-time security monitoring for your workspace</p>
        </div>
        <div class="risk-score">
            <span>Overall Risk:</span>
            <div class="risk-indicator ${this.getRiskClass(report.summary.overallRiskScore)}"></div>
            <strong>${report.summary.overallRiskScore}/10</strong>
        </div>
    </div>
    
    <div class="summary-cards">
        <div class="card">
            <div class="card-number severity-${report.summary.criticalSecrets > 0 ? 'critical' : 'low'}">
                ${report.summary.totalSecrets}
            </div>
            <div class="card-label">Total Secrets</div>
        </div>
        
        <div class="card">
            <div class="card-number severity-${report.summary.criticalSecrets > 0 ? 'critical' : 'low'}">
                ${report.summary.criticalSecrets}
            </div>
            <div class="card-label">Critical Secrets</div>
        </div>
        
        <div class="card">
            <div class="card-number severity-${report.summary.riskyExtensions > 0 ? 'high' : 'low'}">
                ${report.summary.riskyExtensions}
            </div>
            <div class="card-label">Risky Extensions</div>
        </div>
        
        <div class="card">
            <div class="card-number">
                ${report.extensions.length}
            </div>
            <div class="card-label">Total Extensions</div>
        </div>
    </div>
    
    <div class="actions">
        <button onclick="scanWorkspace()">
            <span id="scanWorkspaceBtn">🔍 Scan Workspace</span>
        </button>
        <button onclick="scanExtensions()">
            <span id="scanExtensionsBtn">🧩 Scan Extensions</span>
        </button>
        <button class="secondary" onclick="exportReport('json')">📄 Export JSON</button>
        <button class="secondary" onclick="exportReport('html')">🌐 Export HTML</button>
        <button class="secondary" onclick="exportReport('csv')">📊 Export CSV</button>
    </div>
    
    ${report.summary.recommendations.length > 0 ? `
    <div class="recommendations">
        <h3>💡 Recommendations</h3>
        <ul>
            ${report.summary.recommendations.map(rec => `<li>${rec}</li>`).join('')}
        </ul>
    </div>
    ` : ''}
    
    <div class="section">
        <h2>🔑 Detected Secrets (${report.secrets.length})</h2>
        <div class="findings-list">
            ${report.secrets.length === 0 ? `
                <div class="empty-state">
                    <p>✅ No secrets detected in your workspace</p>
                </div>
            ` : report.secrets.slice(0, 20).map(secret => `
                <div class="finding-item">
                    <div class="finding-info">
                        <div class="finding-title severity-${secret.severity}">
                            ${this.getSeverityIcon(secret.severity)} ${secret.type}
                        </div>
                        <div class="finding-details">
                            ${this.getFileName(secret.filePath)} • Line ${secret.line} • ${Math.round(secret.confidence * 100)}% confidence
                        </div>
                    </div>
                    <div class="finding-actions">
                        <button onclick="showSecretDetails('${secret.type.replace(/'/g, "\\'")}', '${secret.filePath.replace(/'/g, "\\'")}', ${secret.line}, ${secret.column}, '${secret.severity.replace(/'/g, "\\'")}', ${secret.confidence}, '${secret.value.replace(/'/g, "\\'").replace(/\n/g, "\\n").substring(0, 100)}', '${secret.value.replace(/'/g, "\\'").replace(/\n/g, "\\n").substring(0, 300)}', 'Detected secret: **${secret.type.replace(/'/g, "\\'")}**\\n\\nThis may expose sensitive information. Please fix or ignore.')">Details</button>
                    </div>
                </div>
            `).join('')}
            ${report.secrets.length > 20 ? `
                <div class="finding-item">
                    <div class="finding-info">
                        <div class="finding-details">... and ${report.secrets.length - 20} more secrets</div>
                    </div>
                </div>
            ` : ''}
        </div>
    </div>
    
    <div class="section">
        <h2>🧩 Risky Extensions (${report.summary.riskyExtensions})</h2>
        <div class="findings-list">
            ${report.summary.riskyExtensions === 0 ? `
                <div class="empty-state">
                    <p>✅ No risky extensions detected</p>
                </div>
            ` : report.extensions.filter(ext => ext.riskScore >= 5).slice(0, 10).map(ext => `
                <div class="finding-item">
                    <div class="finding-info">
                        <div class="finding-title severity-${ext.riskScore >= 8 ? 'high' : 'medium'}">
                            ${ext.riskScore >= 8 ? '🔴' : '🟡'} ${ext.displayName}
                        </div>
                        <div class="finding-details">
                            ${ext.extensionId} • v${ext.version} • Risk: ${ext.riskScore}/10 • ${ext.riskFactors.length} factors
                        </div>
                    </div>
                    <div class="finding-actions">
                        <button onclick="showExtensionDetails('${ext.extensionId}', '${ext.displayName}', ${ext.riskScore}, ${JSON.stringify(ext.riskFactors).replace(/'/g, "\\'")}')">Details</button>
                    </div>
                </div>
            `).join('')}
        </div>
    </div>
    
    <div id="detailsModal" class="modal" style="display:none;">
      <div class="modal-content">
        <span class="modal-close" onclick="closeDetailsModal()">&times;</span>
        <div class="modal-error-box" id="modalErrorBox"></div>
        <div class="modal-markdown" id="modalMarkdown"></div>
        <div class="modal-actions">
          <button class="ai-btn" onclick="fixWithAI()">Fix With AI</button>
        </div>
      </div>
    </div>
    
    <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
    <script>
        const vscode = acquireVsCodeApi();
        let isScanning = false;
        let currentError = null;
        
        function scanWorkspace() {
            if (isScanning) return;
            isScanning = true;
            
            const btn = document.getElementById('scanWorkspaceBtn');
            const originalText = btn.innerHTML;
            btn.innerHTML = '<span class="loading"></span> Scanning...';
            
            vscode.postMessage({ command: 'scanWorkspace' });
            
            // Reset button after a reasonable time, but don't reload the page
            setTimeout(() => {
                btn.innerHTML = originalText;
                isScanning = false;
            }, 3000);
        }
        
        function scanExtensions() {
            if (isScanning) return;
            isScanning = true;
            
            const btn = document.getElementById('scanExtensionsBtn');
            const originalText = btn.innerHTML;
            btn.innerHTML = '<span class="loading"></span> Scanning...';
            
            vscode.postMessage({ command: 'scanExtensions' });
            
            // Reset button after a reasonable time, but don't reload the page
            setTimeout(() => {
                btn.innerHTML = originalText;
                isScanning = false;
            }, 3000);
        }
        
        function fixSecret(filePath, line, column, length) {
            vscode.postMessage({ 
                command: 'fixSecret', 
                filePath, 
                line, 
                column, 
                length 
            });
        }
        
        function ignoreSecret(filePath, line, column, length) {
            vscode.postMessage({ 
                command: 'ignoreSecret', 
                filePath, 
                line, 
                column, 
                length 
            });
        }
        
        function openFile(filePath, line, column) {
            vscode.postMessage({ 
                command: 'openFile', 
                filePath, 
                line, 
                column 
            });
        }
        
        function exportReport(format) {
            vscode.postMessage({ 
                command: 'exportReport', 
                format 
            });
        }
        
        function showSecretDetails(type, filePath, line, column, severity, confidence, preview, errorMsg, description) {
            currentError = { type, filePath, line, column, severity, confidence, preview, errorMsg, description };
            document.getElementById('detailsModal').style.display = 'flex';
            // Truncate error message to 3 lines
            const lines = errorMsg.split('\n');
            let truncated = lines.slice(0,3).join('\n');
            if (lines.length > 3) truncated += '\n...';
            document.getElementById('modalErrorBox').textContent = truncated;
            // Render markdown description
            document.getElementById('modalMarkdown').innerHTML = marked.parse(description || '');
        }
        
        function showExtensionDetails(extensionId, displayName, riskScore, riskFactors) {
            const riskFactorsArray = JSON.parse(riskFactors);
            currentError = { 
                type: 'Extension Risk', 
                filePath: 'N/A', 
                line: 0, 
                column: 0, 
                severity: riskScore > 7 ? 'high' : riskScore > 4 ? 'medium' : 'low', 
                confidence: riskScore / 10, 
                preview: extensionId, 
                errorMsg: 'Extension: ' + displayName + '\\nRisk Score: ' + riskScore + '/10\\nFactors: ' + riskFactorsArray.join(', '), 
                description: '### Extension Security Analysis\\n\\n**Extension:** ' + displayName + '\\n**ID:** ' + extensionId + '\\n**Risk Score:** ' + riskScore + '/10\\n\\n**Risk Factors:**\\n' + riskFactorsArray.map(function(factor) { return '- ' + factor; }).join('\\n') + '\\n\\nThis extension has been flagged for potential security concerns. Review the permissions and functionality.'
            };
            document.getElementById('detailsModal').style.display = 'flex';
            // Truncate error message to 3 lines
            const lines = currentError.errorMsg.split('\\n');
            let truncated = lines.slice(0,3).join('\\n');
            if (lines.length > 3) truncated += '\\n...';
            document.getElementById('modalErrorBox').textContent = truncated;
            // Render markdown description
            document.getElementById('modalMarkdown').innerHTML = marked.parse(currentError.description || '');
        }
        
        function closeDetailsModal() {
            document.getElementById('detailsModal').style.display = 'none';
        }
        
        function fixWithAI() {
            vscode.postMessage({ command: 'openLLMChat', error: currentError });
            closeDetailsModal();
        }
        
        // Listen for updates from extension
        window.addEventListener('message', event => {
            const message = event.data;
            if (message.command === 'updateData') {
                // Instead of reloading, update the content dynamically
                updateDashboardContent(message.data);
            }
        });
        
        function updateDashboardContent(report) {
            // Update the summary cards
            const cards = document.querySelectorAll('.card-number');
            if (cards.length >= 4) {
                cards[0].textContent = report.summary.totalSecrets;
                cards[1].textContent = report.summary.criticalSecrets;
                cards[2].textContent = report.summary.riskyExtensions;
                cards[3].textContent = report.extensions.length;
            }
            
            // Update the risk score
            const riskIndicator = document.querySelector('.risk-indicator');
            const riskScore = document.querySelector('.risk-score strong');
            if (riskIndicator && riskScore) {
                riskIndicator.className = 'risk-indicator ' + getRiskClass(report.summary.overallRiskScore);
                riskScore.textContent = report.summary.overallRiskScore + '/10';
            }
            
            // Show a subtle notification that data was updated
            showUpdateNotification();
        }
        
        function getRiskClass(riskScore) {
            if (riskScore >= 7) return 'risk-high';
            if (riskScore >= 4) return 'risk-medium';
            return 'risk-low';
        }
        
        function showUpdateNotification() {
            // Create a temporary notification
            const notification = document.createElement('div');
            notification.style.cssText = \`
                position: fixed;
                top: 20px;
                right: 20px;
                background: var(--vscode-notifications-background);
                color: var(--vscode-notifications-foreground);
                padding: 10px 15px;
                border-radius: 4px;
                border: 1px solid var(--vscode-notifications-border);
                z-index: 1000;
                animation: slideIn 0.3s ease-out;
            \`;
            notification.textContent = '✅ Dashboard updated with latest scan results';
            
            document.body.appendChild(notification);
            
            setTimeout(() => {
                notification.style.animation = 'slideOut 0.3s ease-in forwards';
                setTimeout(() => {
                    if (notification.parentNode) {
                        notification.parentNode.removeChild(notification);
                    }
                }, 300);
            }, 2000);
        }
        
        // Add CSS for notifications
        const style = document.createElement('style');
        style.textContent = \`
            @keyframes slideIn {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
            @keyframes slideOut {
                from { transform: translateX(0); opacity: 1; }
                to { transform: translateX(100%); opacity: 0; }
            }
        \`;
        document.head.appendChild(style);
    </script>
</body>
</html>`;
    }

    private getRiskClass(riskScore: number): string {
        if (riskScore >= 7) return 'risk-high';
        if (riskScore >= 4) return 'risk-medium';
        return 'risk-low';
    }

    private getSeverityIcon(severity: string): string {
        switch (severity) {
            case 'critical': return '🚨';
            case 'high': return '🔴';
            case 'medium': return '🟡';
            case 'low': return '🟢';
            default: return '⚪';
        }
    }

    private getFileName(filePath: string): string {
        const parts = filePath.split(/[/\\]/);
        return parts[parts.length - 1];
    }

    private getDetailsHtml(details: any): string {
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Security Details</title>
    <style>
        body {
            font-family: var(--vscode-font-family);
            color: var(--vscode-foreground);
            background: var(--vscode-background);
            margin: 0;
            padding: 20px;
            line-height: 1.6;
        }
        
        .details-container {
            max-width: 800px;
            margin: 0 auto;
        }
        
        .detail-section {
            background: var(--vscode-badge-background);
            border: 1px solid var(--vscode-panel-border);
            border-radius: 6px;
            padding: 20px;
            margin-bottom: 20px;
        }
        
        .detail-title {
            font-size: 1.2em;
            font-weight: bold;
            margin-bottom: 15px;
            display: flex;
            align-items: center;
            gap: 10px;
        }
        
        .detail-content {
            margin-left: 30px;
        }
        
        .risk-factor {
            background: var(--vscode-inputValidation-warningBackground);
            border-left: 4px solid var(--vscode-inputValidation-warningBorder);
            padding: 10px 15px;
            margin: 10px 0;
            border-radius: 0 4px 4px 0;
        }
        
        .high-risk {
            background: var(--vscode-inputValidation-errorBackground);
            border-left-color: var(--vscode-inputValidation-errorBorder);
        }
        
        .code-snippet {
            background: var(--vscode-textCodeBlock-background);
            border: 1px solid var(--vscode-panel-border);
            border-radius: 4px;
            padding: 15px;
            margin: 10px 0;
            font-family: var(--vscode-editor-font-family);
            font-size: var(--vscode-editor-font-size);
            overflow-x: auto;
        }
        
        .meta-info {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 15px;
            margin-top: 15px;
        }
        
        .meta-item {
            background: var(--vscode-textCodeBlock-background);
            padding: 10px;
            border-radius: 4px;
        }
        
        .meta-label {
            font-weight: bold;
            color: var(--vscode-symbolIcon-keywordForeground);
        }
        
        .recommendations {
            background: var(--vscode-inputValidation-infoBackground);
            border-left: 4px solid var(--vscode-inputValidation-infoBorder);
            padding: 15px;
            border-radius: 0 4px 4px 0;
            margin-top: 20px;
        }
        
        .recommendations h4 {
            margin-top: 0;
            color: var(--vscode-inputValidation-infoBorder);
        }
        
        ul {
            margin: 10px 0;
            padding-left: 20px;
        }
        
        li {
            margin: 5px 0;
        }
    </style>
</head>
<body>
    <div class="details-container">
        <div class="detail-section">
            <div class="detail-title">
                ${details.type === 'extension' ? '🧩' : '🔑'} ${details.title || 'Security Issue Details'}
            </div>
            <div class="detail-content">
                ${details.description || 'No description available'}
            </div>
        </div>
        
        ${details.riskFactors ? `
        <div class="detail-section">
            <div class="detail-title">⚠️ Risk Factors</div>
            <div class="detail-content">
                ${details.riskFactors.map((factor: any) => `
                    <div class="risk-factor ${factor.severity === 'high' ? 'high-risk' : ''}">
                        <strong>${factor.category}:</strong> ${factor.description}
                        ${factor.impact ? `<br><small>Impact: ${factor.impact}</small>` : ''}
                    </div>
                `).join('')}
            </div>
        </div>
        ` : ''}
        
        ${details.code ? `
        <div class="detail-section">
            <div class="detail-title">📝 Code Context</div>
            <div class="detail-content">
                <div class="code-snippet">${details.code}</div>
            </div>
        </div>
        ` : ''}
        
        <div class="detail-section">
            <div class="detail-title">📊 Metadata</div>
            <div class="detail-content">
                <div class="meta-info">
                    ${details.filePath ? `
                    <div class="meta-item">
                        <div class="meta-label">File:</div>
                        <div>${details.filePath}</div>
                    </div>
                    ` : ''}
                    ${details.line ? `
                    <div class="meta-item">
                        <div class="meta-label">Line:</div>
                        <div>${details.line}</div>
                    </div>
                    ` : ''}
                    ${details.confidence ? `
                    <div class="meta-item">
                        <div class="meta-label">Confidence:</div>
                        <div>${Math.round(details.confidence * 100)}%</div>
                    </div>
                    ` : ''}
                    ${details.riskScore ? `
                    <div class="meta-item">
                        <div class="meta-label">Risk Score:</div>
                        <div>${details.riskScore}/10</div>
                    </div>
                    ` : ''}
                </div>
            </div>
        </div>
        
        <div class="recommendations">
            <h4>💡 Recommendations</h4>
            <ul>
                ${details.type === 'extension' ? `
                    <li>Review the extension's permissions and functionality</li>
                    <li>Check if the extension is actively maintained</li>
                    <li>Consider alternatives with better security practices</li>
                    <li>Monitor the extension for security updates</li>
                ` : `
                    <li>Replace hardcoded secrets with environment variables</li>
                    <li>Use a secure secret management system</li>
                    <li>Rotate any exposed credentials immediately</li>
                    <li>Review commit history for secret exposure</li>
                `}
            </ul>
        </div>
    </div>
</body>
</html>`;
    }

    private async openLLMChatPanel(error: any) {
        // Create a new webview panel for LLM chat
        const llmPanel = vscode.window.createWebviewPanel(
            'securityLLMChat',
            '🤖 AI Security Assistant',
            vscode.ViewColumn.Beside,
            {
                enableScripts: true,
                retainContextWhenHidden: true
            }
        );
        llmPanel.webview.html = this.getLLMChatHtml(error);
    }

    private getLLMChatHtml(error: any): string {
        // Get API config from VS Code settings
        const config = vscode.workspace.getConfiguration('security-whisperer');
        const apiKey = config.get<string>('llmApiKey') || '';
        const apiEndpoint = config.get<string>('llmApiEndpoint') || 'https://api.openai.com/v1/chat/completions';
        // Pass config to webview via script
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>AI Security Assistant</title>
    <style>
        body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-background); margin: 0; padding: 20px; }
        .chat-container { max-width: 700px; margin: 0 auto; }
        .chat-header { font-size: 1.3em; font-weight: bold; margin-bottom: 18px; }
        .chat-messages { background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border); border-radius: 6px; padding: 18px; min-height: 180px; margin-bottom: 18px; }
        .chat-message { margin-bottom: 16px; }
        .user { color: #007acc; font-weight: bold; }
        .ai { color: #28a745; font-weight: bold; }
        .chat-input { display: flex; gap: 8px; }
        .chat-input textarea { flex: 1; padding: 8px; border-radius: 4px; border: 1px solid var(--vscode-input-border); font-size: 14px; }
        .chat-input button { background: #007acc; color: #fff; border: none; border-radius: 4px; padding: 8px 18px; font-size: 15px; font-weight: bold; cursor: pointer; }
        .chat-input button:hover { background: #005fa3; }
    </style>
</head>
<body>
    <div class="chat-container">
        <div class="chat-header">🤖 AI Security Assistant</div>
        <div class="chat-messages" id="chatMessages">
            <div class="chat-message user">User: <pre>${error.errorMsg}\n${error.description}</pre></div>
            <div class="chat-message ai" id="aiResponse">AI: <em>Analyzing and preparing a fix...</em></div>
        </div>
        <div class="chat-input">
            <textarea id="userInput" rows="2" placeholder="Ask a follow-up or clarify..."></textarea>
            <button onclick="sendToAI()">Send</button>
        </div>
    </div>
    <script>
        const apiKey = "${apiKey}";
        const apiEndpoint = "${apiEndpoint}";
        let chatHistory = [
            { role: 'user', content: \`${error.errorMsg}\n${error.description}\` }
        ];
        async function callLLM(messages) {
            document.getElementById('aiResponse').innerHTML = 'AI: <em>Thinking...</em>';
            try {
                const res = await fetch(apiEndpoint, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + apiKey
                    },
                    body: JSON.stringify({
                        model: 'gpt-3.5-turbo',
                        messages: messages
                    })
                });
                const data = await res.json();
                const aiMsg = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content ? data.choices[0].message.content : 'No response.';
                document.getElementById('aiResponse').innerHTML = 'AI: <pre>' + aiMsg + '</pre>';
                chatHistory.push({ role: 'assistant', content: aiMsg });
            } catch (err) {
                document.getElementById('aiResponse').innerHTML = 'AI: <span style="color:red">Error: ' + err + '</span>';
            }
        }
        callLLM(chatHistory);
        function sendToAI() {
            const input = document.getElementById('userInput').value;
            const chat = document.getElementById('chatMessages');
            chat.innerHTML += "<div class='chat-message user'>User: <pre>" + input + "</pre></div>";
            chat.innerHTML += "<div class='chat-message ai'>AI: <em>Thinking...</em></div>";
            chatHistory.push({ role: 'user', content: input });
            callLLM(chatHistory);
        }
    </script>
</body>
</html>`;
    }
}
