import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import {
    ExtensionFinding,
    RiskFactor,
    RiskFactorType,
    Severity,
    NetworkActivity,
    FileSystemAccess,
    SuspiciousPattern
} from '../types/SecurityTypes';
import { SecretDetector } from '../detectors/SecretDetector';

export class ExtensionScanner {
    private suspiciousPatterns: Array<{ pattern: RegExp; type: RiskFactorType; severity: Severity; description: string }> = [];
    private secretDetector?: SecretDetector;

    constructor(secretDetector?: SecretDetector) {
        this.initializeSuspiciousPatterns();
        this.secretDetector = secretDetector;
    }

    private initializeSuspiciousPatterns() {
        this.suspiciousPatterns = [
            // Network access patterns
            {
                pattern: /(?:https?:\/\/|fetch\(|axios\.|request\(|XMLHttpRequest)/gi,
                type: RiskFactorType.NETWORK_ACCESS,
                severity: Severity.MEDIUM,
                description: 'Makes HTTP requests'
            },
            {
                pattern: /(?:child_process|spawn|exec|fork)/gi,
                type: RiskFactorType.PROCESS_EXECUTION,
                severity: Severity.HIGH,
                description: 'Executes system processes'
            },
            {
                pattern: /(?:fs\.writeFile|fs\.readFile|fs\.unlink|fs\.mkdir)/gi,
                type: RiskFactorType.FILE_SYSTEM_ACCESS,
                severity: Severity.MEDIUM,
                description: 'Accesses file system'
            },
            {
                pattern: /(?:eval\(|Function\(|new Function)/gi,
                type: RiskFactorType.SUSPICIOUS_CODE,
                severity: Severity.HIGH,
                description: 'Uses dynamic code execution'
            },
            {
                pattern: /(?:atob|btoa|Buffer\.from.*base64)/gi,
                type: RiskFactorType.OBFUSCATED_CODE,
                severity: Severity.MEDIUM,
                description: 'Uses base64 encoding/decoding'
            },
            {
                pattern: /(?:telemetry|analytics|tracking|metrics)/gi,
                type: RiskFactorType.DATA_EXFILTRATION,
                severity: Severity.LOW,
                description: 'Contains telemetry code'
            },
            {
                pattern: /(?:keytar|vscode\.workspace\.getConfiguration|SecretStorage)/gi,
                type: RiskFactorType.DATA_EXFILTRATION,
                severity: Severity.HIGH,
                description: 'Accesses VS Code secrets or configuration'
            }
        ];
    }

    async scanInstalledExtensions(
        progress?: vscode.Progress<{ message?: string; increment?: number }>,
        token?: vscode.CancellationToken
    ): Promise<ExtensionFinding[]> {
        const extensions = vscode.extensions.all.filter(ext => !ext.id.startsWith('vscode.'));
        const findings: ExtensionFinding[] = [];
        
        progress?.report({ message: `Scanning ${extensions.length} extensions...` });

        for (let i = 0; i < extensions.length; i++) {
            if (token?.isCancellationRequested) {
                break;
            }

            const extension = extensions[i];
            progress?.report({ 
                message: `Scanning ${extension.id}...`,
                increment: (100 / extensions.length)
            });

            try {
                const finding = await this.scanSingleExtension(extension);
                if (finding) {
                    findings.push(finding);
                }
            } catch (error) {
                console.error(`Failed to scan extension ${extension.id}:`, error);
            }
        }

        return findings;
    }

    private async scanSingleExtension(extension: vscode.Extension<any>): Promise<ExtensionFinding | null> {
        try {
            const manifest = extension.packageJSON;
            const extensionPath = extension.extensionPath;
            
            const riskFactors: RiskFactor[] = [];
            const networkActivity: NetworkActivity[] = [];
            const fileSystemAccess: FileSystemAccess[] = [];
            const suspiciousPatterns: SuspiciousPattern[] = [];

            // Analyze manifest permissions
            await this.analyzeManifestPermissions(manifest, riskFactors);

            // Scan extension code
            await this.scanExtensionCode(extensionPath, riskFactors, networkActivity, fileSystemAccess, suspiciousPatterns);

            // Calculate risk score
            const riskScore = this.calculateRiskScore(riskFactors, manifest);

            const finding: ExtensionFinding = {
                id: extension.id,
                extensionId: extension.id,
                displayName: manifest.displayName || extension.id,
                version: manifest.version || '0.0.0',
                riskScore,
                riskFactors,
                permissions: this.extractPermissions(manifest),
                networkActivity,
                fileSystemAccess,
                suspiciousPatterns,
                lastScanned: new Date()
            };

            return finding;
        } catch (error) {
            console.error(`Error scanning extension ${extension.id}:`, error);
            return null;
        }
    }

    private async analyzeManifestPermissions(manifest: any, riskFactors: RiskFactor[]) {
        // Check for suspicious activation events
        if (manifest.activationEvents) {
            const suspiciousEvents = ['*', 'onStartupFinished'];
            for (const event of manifest.activationEvents) {
                if (suspiciousEvents.includes(event)) {
                    riskFactors.push({
                        type: RiskFactorType.PERMISSIONS_ESCALATION,
                        description: `Activates on suspicious event: ${event}`,
                        severity: event === '*' ? Severity.HIGH : Severity.MEDIUM,
                        evidence: [event]
                    });
                }
            }
        }

        // Check for broad command contributions
        if (manifest.contributes?.commands?.length > 20) {
            riskFactors.push({
                type: RiskFactorType.PERMISSIONS_ESCALATION,
                description: `Contributes many commands (${manifest.contributes.commands.length})`,
                severity: Severity.MEDIUM,
                evidence: [`${manifest.contributes.commands.length} commands`]
            });
        }

        // Check for sensitive configuration access
        if (manifest.contributes?.configuration) {
            const config = manifest.contributes.configuration;
            if (config.properties) {
                const sensitiveProps = Object.keys(config.properties).filter(prop => 
                    prop.toLowerCase().includes('token') || 
                    prop.toLowerCase().includes('key') || 
                    prop.toLowerCase().includes('secret')
                );
                
                if (sensitiveProps.length > 0) {
                    riskFactors.push({
                        type: RiskFactorType.DATA_EXFILTRATION,
                        description: 'Requests sensitive configuration properties',
                        severity: Severity.HIGH,
                        evidence: sensitiveProps
                    });
                }
            }
        }
    }

    private async scanExtensionCode(
        extensionPath: string,
        riskFactors: RiskFactor[],
        networkActivity: NetworkActivity[],
        fileSystemAccess: FileSystemAccess[],
        suspiciousPatterns: SuspiciousPattern[],
        secretFindings?: Array<{ file: string; count: number; sample: string; severity: Severity }>
    ) {
        try {
            const files = await this.getJavaScriptFiles(extensionPath);
            
            for (const file of files.slice(0, 15)) { // Slightly higher limit to include more files
                try {
                    const content = fs.readFileSync(file, 'utf8');
                    await this.analyzeFileContent(content, file, riskFactors, networkActivity, fileSystemAccess, suspiciousPatterns);
                    if (this.secretDetector && secretFindings) {
                        const findings = await this.secretDetector.scanText(content, file);
                        if (findings.length > 0) {
                            const rawSecret = findings[0].value;
                            const redactedSample = rawSecret.length <= 6
                                ? '***'
                                : `${rawSecret.slice(0, 4)}****(${rawSecret.length} chars)`;
                            secretFindings.push({
                                file,
                                count: findings.length,
                                sample: redactedSample,
                                severity: findings.some(f => f.severity === Severity.CRITICAL) ? Severity.CRITICAL : Severity.HIGH
                            });
                        }
                    }
                } catch (error) {
                    // Skip files that can't be read
                    continue;
                }
            }
        } catch (error) {
            console.error(`Error scanning extension code at ${extensionPath}:`, error);
        }
    }

    private async getJavaScriptFiles(dir: string): Promise<string[]> {
        const files: string[] = [];
        
        try {
            const items = fs.readdirSync(dir);
            
            for (const item of items) {
                const fullPath = path.join(dir, item);
                const stat = fs.statSync(fullPath);
                
                if (stat.isDirectory() && !item.startsWith('.') && item !== 'node_modules') {
                    // Recursively scan subdirectories (limited depth)
                    if (fullPath.split(path.sep).length - dir.split(path.sep).length < 3) {
                        files.push(...await this.getJavaScriptFiles(fullPath));
                    }
                } else if (stat.isFile() && (item.endsWith('.js') || item.endsWith('.ts'))) {
                    files.push(fullPath);
                }
            }
        } catch (error) {
            // Directory not accessible
        }
        
        return files;
    }

    private async analyzeFileContent(
        content: string,
        filePath: string,
        riskFactors: RiskFactor[],
        networkActivity: NetworkActivity[],
        fileSystemAccess: FileSystemAccess[],
        suspiciousPatterns: SuspiciousPattern[]
    ) {
        const lines = content.split('\n');

        // Check for suspicious patterns
        for (const patternInfo of this.suspiciousPatterns) {
            const matches = content.matchAll(patternInfo.pattern);
            const matchesArray = Array.from(matches);
            
            if (matchesArray.length > 0) {
                const evidence = matchesArray.map(match => match[0]).slice(0, 5); // Limit evidence
                
                riskFactors.push({
                    type: patternInfo.type,
                    description: patternInfo.description,
                    severity: patternInfo.severity,
                    evidence
                });

                // Create suspicious pattern entry
                suspiciousPatterns.push({
                    pattern: patternInfo.pattern.source,
                    description: patternInfo.description,
                    severity: patternInfo.severity,
                    matches: matchesArray.slice(0, 3).map(match => {
                        const position = this.getLineNumber(content, match.index || 0);
                        return {
                            filePath,
                            line: position + 1,
                            context: lines[position]?.trim() || ''
                        };
                    })
                });
            }
        }

        // Detect network activity
        const urlMatches = content.matchAll(/https?:\/\/[^\s'"<>]+/gi);
        for (const match of urlMatches) {
            if (match[0]) {
                networkActivity.push({
                    url: match[0],
                    method: 'GET', // Default assumption
                    suspicious: this.isSuspiciousUrl(match[0]),
                    reason: this.isSuspiciousUrl(match[0]) ? 'Suspicious domain or protocol' : undefined
                });
            }
        }

        // Detect file system access
        const fsMatches = content.matchAll(/fs\.(?:writeFile|readFile|unlink|mkdir|rmdir|stat)\s*\(/gi);
        for (const match of fsMatches) {
            if (match[0]) {
                fileSystemAccess.push({
                    path: 'unknown', // Would need more sophisticated parsing
                    operation: this.inferFsOperation(match[0]),
                    suspicious: true,
                    reason: 'Direct file system access detected'
                });
            }
        }
    }

    private getLineNumber(content: string, index: number): number {
        return content.substring(0, index).split('\n').length - 1;
    }

    private isSuspiciousUrl(url: string): boolean {
        const suspiciousDomains = [
            'pastebin.com',
            'bit.ly',
            'tinyurl.com',
            'raw.githubusercontent.com'
        ];
        
        return suspiciousDomains.some(domain => url.includes(domain)) ||
               url.includes('token=') ||
               url.includes('key=') ||
               url.includes('password=');
    }

    private inferFsOperation(match: string): 'read' | 'write' | 'execute' {
        if (match.includes('writeFile') || match.includes('mkdir')) return 'write';
        if (match.includes('readFile') || match.includes('stat')) return 'read';
        return 'execute';
    }

    private calculateRiskScore(riskFactors: RiskFactor[], manifest: any): number {
        let score = 0;

        // Base risk factors
        for (const factor of riskFactors) {
            switch (factor.severity) {
                case Severity.LOW:
                    score += 1;
                    break;
                case Severity.MEDIUM:
                    score += 2;
                    break;
                case Severity.HIGH:
                    score += 4;
                    break;
                case Severity.CRITICAL:
                    score += 6;
                    break;
            }
        }

        // Publisher trust (built-in extensions are more trusted)
        if (manifest.publisher && manifest.publisher === 'Microsoft') {
            score = Math.max(0, score - 2);
        }

        // Popular extensions are generally safer
        if (manifest.statistics?.downloads > 100000) {
            score = Math.max(0, score - 1);
        }

        return Math.min(10, score); // Cap at 10
    }

    private extractPermissions(manifest: any): string[] {
        const permissions: string[] = [];

        if (manifest.activationEvents) {
            permissions.push(...manifest.activationEvents);
        }

        if (manifest.contributes) {
            const contribs = Object.keys(manifest.contributes);
            permissions.push(...contribs.map(c => `contributes.${c}`));
        }

        return permissions;
    }
}
