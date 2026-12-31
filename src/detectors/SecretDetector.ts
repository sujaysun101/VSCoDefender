import * as vscode from 'vscode';
import { SecretFinding, SecretPattern, SecretType, Severity } from '../types/SecurityTypes';
import { defaultPatterns } from './patterns';
import { createHash } from 'crypto';

export class SecretDetector {
    private patterns: SecretPattern[] = [];
    private customPatterns: SecretPattern[] = [];
    
    constructor() {
        this.initializeDefaultPatterns();
        this.loadCustomPatterns();
    }

    private initializeDefaultPatterns() { this.patterns = [...defaultPatterns]; }

    private loadCustomPatterns() {
        const config = vscode.workspace.getConfiguration('security-whisperer');
        const customPatterns = config.get<string[]>('customSecretPatterns', []);
        
        for (const pattern of customPatterns) {
            try {
                this.customPatterns.push({
                    name: 'Custom Pattern',
                    regex: new RegExp(pattern, 'gi'),
                    type: SecretType.CUSTOM,
                    severity: Severity.MEDIUM,
                    description: 'Custom pattern match'
                });
            } catch (error) {
                console.warn(`Invalid custom pattern: ${pattern}`, error);
            }
        }
    }

    async scanText(text: string, filePath: string): Promise<SecretFinding[]> {
        const findings: SecretFinding[] = [];
        const lines = text.split('\n');
        const allPatterns = [...this.patterns, ...this.customPatterns];

        for (const pattern of allPatterns) {
            const matches = text.matchAll(pattern.regex);
            
            for (const match of matches) {
                if (!match[0] || match.index === undefined) {
                    continue;
                }

                const position = this.getLineAndColumn(text, match.index);
                const range = new vscode.Range(
                    position.line,
                    position.column,
                    position.line,
                    position.column + match[0].length
                );

                // Apply entropy check if specified
                if (pattern.entropyThreshold && this.calculateEntropy(match[0]) < pattern.entropyThreshold) {
                    continue;
                }

                // Check for false positives
                if (this.isFalsePositive(match[0], lines[position.line], pattern)) {
                    continue;
                }

                const finding: SecretFinding = {
                    id: this.generateFindingId(filePath, match[0], position),
                    type: pattern.type,
                    value: match[0],
                    filePath,
                    line: position.line + 1,
                    column: position.column + 1,
                    range,
                    severity: pattern.severity,
                    confidence: this.calculateConfidence(match[0], pattern),
                    rule: pattern.name,
                    context: this.getContext(lines, position.line),
                    isIgnored: false,
                    detectionTime: new Date()
                };

                findings.push(finding);
            }
        }

        return findings;
    }

    async scanFile(filePath: string): Promise<SecretFinding[]> {
        try {
            const document = await vscode.workspace.openTextDocument(filePath);
            return await this.scanText(document.getText(), filePath);
        } catch (error) {
            console.error(`Failed to scan file ${filePath}:`, error);
            return [];
        }
    }

    private getLineAndColumn(text: string, index: number): { line: number; column: number } {
        const lines = text.substring(0, index).split('\n');
        const line = lines.length - 1;
        const column = lines[line].length;
        return { line, column };
    }

    private calculateEntropy(str: string): number {
        if (str.length === 0) return 0;
        
        const frequency: { [char: string]: number } = {};
        for (const char of str) {
            frequency[char] = (frequency[char] || 0) + 1;
        }

        let entropy = 0;
        for (const char in frequency) {
            const p = frequency[char] / str.length;
            entropy -= p * Math.log2(p);
        }

        return entropy;
    }

    private isFalsePositive(match: string, line: string, pattern: SecretPattern): boolean {
        // Check for common false positives
        const falsePositivePatterns = [
            /test|example|sample|demo|placeholder|dummy/i,
            /xxx+|aaa+|bbb+|111+|000+/i,
            /^[A-Z_]+$/,  // All caps constants
            /^[a-z]+$/,   // All lowercase
            // IMDS endpoints (AWS/Azure instance metadata service)
            /169\.254\.169\.254|metadata.*instance/i
        ];

        for (const fp of falsePositivePatterns) {
            if (fp.test(match) || fp.test(line)) {
                return true;
            }
        }

        // Check for comments
        if (line.trim().startsWith('//') || line.trim().startsWith('#') || line.includes('/*')) {
            return true;
        }

        return false;
    }

    private calculateConfidence(match: string, pattern: SecretPattern): number {
        let confidence = 0.7; // Base confidence

        // Higher confidence for specific patterns
        if (pattern.type === SecretType.AWS_KEY || pattern.type === SecretType.GITHUB_TOKEN) {
            confidence = 0.95;
        }

        // Adjust based on entropy
        const entropy = this.calculateEntropy(match);
        if (entropy > 4.0) confidence += 0.1;
        if (entropy > 5.0) confidence += 0.1;

        // Adjust based on keywords
        if (pattern.keywords) {
            const hasKeywords = pattern.keywords.some(keyword => 
                match.toLowerCase().includes(keyword.toLowerCase())
            );
            if (hasKeywords) confidence += 0.1;
        }

        return Math.min(confidence, 1.0);
    }

    private getContext(lines: string[], lineIndex: number): string {
        const contextSize = 2;
        const start = Math.max(0, lineIndex - contextSize);
        const end = Math.min(lines.length, lineIndex + contextSize + 1);
        
        return lines.slice(start, end).join('\n');
    }

    private generateFindingId(filePath: string, value: string, position: { line: number; column: number }): string {
        const hash = createHash('md5')
            .update(`${filePath}:${position.line}:${position.column}:${value}`)
            .digest('hex');
        return hash.substring(0, 8);
    }

    refreshPatterns() {
        this.loadCustomPatterns();
    }
}
