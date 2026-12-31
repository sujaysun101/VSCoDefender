import * as assert from 'assert';
import * as vscode from 'vscode';
import { SecretDetector } from '../../detectors/SecretDetector';
import { SecurityReportManager } from '../../managers/SecurityReportManager';
import { SecretType } from '../../types/SecurityTypes';

suite('Security Whisperer Integration Tests', () => {
    let mockContext: vscode.ExtensionContext;
    let detector: SecretDetector;
    let reportManager: SecurityReportManager;

    setup(() => {
        // Create mock extension context
        mockContext = {
            subscriptions: [],
            workspaceState: {
                get: () => undefined,
                update: () => Promise.resolve(),
                keys: () => []
            },
            globalState: {
                get: () => undefined,
                update: () => Promise.resolve(),
                keys: () => [],
                setKeysForSync: () => {}
            },
            extensionPath: '',
            extensionUri: vscode.Uri.file(''),
            environmentVariableCollection: {} as any,
            extensionMode: vscode.ExtensionMode.Test,
            logUri: vscode.Uri.file(''),
            storagePath: '',
            globalStorageUri: vscode.Uri.file(''),
            logPath: '',
            globalStoragePath: '',
            secrets: {} as any,
            extension: {} as any,
            asAbsolutePath: (path: string) => path,
            storageUri: vscode.Uri.file(''),
            languageModelAccessInformation: {} as any
        };

        detector = new SecretDetector();
        reportManager = new SecurityReportManager(mockContext);
    });

    test('End-to-End Secret Detection Flow', async () => {
        // Test complete flow from detection to reporting
        const testCode = `
            const apiKey = "sk-1234567890abcdef1234567890abcdef12345678";
            const safeValue = process.env.API_KEY;
        `;

        const findings = await detector.scanText(testCode, 'test.js');
        assert.strictEqual(findings.length, 1);
        assert.strictEqual(findings[0].type, SecretType.API_KEY);

        // Test report generation
        await reportManager.updateSecretFindings(findings);
        const report = reportManager.generateReport();
        
        assert.strictEqual(report.secrets.length, 1);
        assert.strictEqual(report.summary.totalSecrets, 1);
    });

    test('IMDS URL should not be detected as secret', async () => {
        const testCode = `
            const imdsUrl = "http://169.254.169.254/metadata/instance/compute";
            const azureImds = "http://169.254.169.254/metadata/instance?api-version=2021-02-01";
            fetch(imdsUrl);
        `;

        const findings = await detector.scanText(testCode, 'test.js');
        
        // Should not detect IMDS URLs as secrets
        assert.strictEqual(findings.length, 0, 'IMDS URLs should not be detected as secrets');
    });

    test('Dashboard Integration', async () => {
        // Test dashboard with mock data
        // Import SecretType from the correct location
        // import { SecretType } from '../../models/SecretFinding'; // Uncomment if needed

        const mockSecrets = [
            {
                id: 'mock-aws-key-1',
                type: SecretType.AWS_KEY,
                filePath: 'test.js',
                line: 1,
                column: 10,
                value: 'AKIATEST123456789012',
                range: new vscode.Range(0, 10, 0, 30),
                severity: 'critical' as any,
                confidence: 0.95,
                rule: 'AWS Access Key',
                context: 'const key = "AKIATEST123456789012"',
                isIgnored: false,
                detectionTime: new Date()
            }
        ];

        await reportManager.updateSecretFindings(mockSecrets);
        const report = reportManager.generateReport();

        assert.strictEqual(report.secrets.length, 1);
        assert.strictEqual(report.summary.totalSecrets, 1);
        assert.strictEqual(report.summary.criticalSecrets, 1);
        assert.ok(report.summary.overallRiskScore > 0);
    });
});
