import * as assert from 'assert';
import { SecretDetector } from '../../detectors/SecretDetector';
import { SecretType, Severity } from '../../types/SecurityTypes';

suite('SecretDetector Tests', () => {
    let detector: SecretDetector;

    setup(() => {
        detector = new SecretDetector();
    });

    test('should create SecretDetector instance', () => {
        assert.ok(detector);
        assert.ok(detector instanceof SecretDetector);
    });

    test('should detect AWS access keys', async () => {
        const syntheticAws = 'AKIA' + 'IOSFODNN7ZQXPMLK';
        const code = `const accessKey = "${syntheticAws}";`;
        const findings = await detector.scanText(code, 'config.js');

        assert.strictEqual(findings.length, 1);
        assert.strictEqual(findings[0].type, SecretType.AWS_KEY);
        assert.strictEqual(findings[0].severity, Severity.HIGH);
        assert.ok(findings[0].confidence > 0.9);
    });

    test('should detect GitHub tokens', async () => {
        const code = `const token = "ghp_1234567890abcdef1234567890abcdef123456";`;
        const findings = await detector.scanText(code, 'test.js');
        
        assert.strictEqual(findings.length, 1);
        assert.strictEqual(findings[0].type, SecretType.GITHUB_TOKEN);
        assert.ok(findings[0].confidence > 0.9);
    });

    test('should ignore IMDS URLs', async () => {
        const code = `
            const imdsUrl = "http://169.254.169.254/metadata/instance/compute";
            const azureMetadata = "http://169.254.169.254/metadata/instance?api-version=2021-02-01";
        `;
        const findings = await detector.scanText(code, 'test.js');
        
        // Should not detect IMDS URLs as secrets
        assert.strictEqual(findings.length, 0, 'IMDS URLs should not be detected as secrets');
    });

    test('should ignore test patterns', async () => {
        const code = `
            const testKey = "sk-test_1234567890abcdef1234567890abcdef12345678";
            const exampleToken = "AKIAEXAMPLE1234567890";
            const demoSecret = "demo_secret_123456789012345678901234567890";
        `;
        const findings = await detector.scanText(code, 'test.js');
        
        assert.strictEqual(findings.length, 0);
    });

    test('should ignore comments', async () => {
        const code = `
            // const apiKey = "sk-1234567890abcdef1234567890abcdef12345678";
            /* const githubToken = "ghp_1234567890abcdef1234567890abcdef123456"; */
        `;
        const findings = await detector.scanText(code, 'test.js');
        
        assert.strictEqual(findings.length, 0);
    });

    test('should detect real API keys', async () => {
        const syntheticOpenAi = 'sk-proj-' + '1234567890abcdef1234567890abcdef12345678';
        const syntheticStripe = 'sk_live_' + 'Ab12Cd34Ef56Gh78Ij90';
        const code = `
            const openaiKey = "${syntheticOpenAi}";
            const stripeKey = "${syntheticStripe}";
        `;
        const findings = await detector.scanText(code, 'config.js');

        assert.strictEqual(findings.length, 2);
        assert.strictEqual(findings[0].type, SecretType.API_KEY);
        assert.strictEqual(findings[1].type, SecretType.API_KEY);
    });

    test('should detect database URLs', async () => {
        const code = `
            const mongoUrl = "mongodb://user:password123@cluster0.mongodb.net/myapp";
            const postgresUrl = "postgresql://admin:secret@localhost:5432/db";
        `;
        const findings = await detector.scanText(code, 'test.js');
        
        assert.strictEqual(findings.length, 2);
        assert.strictEqual(findings[0].type, SecretType.DATABASE_URL);
        assert.strictEqual(findings[1].type, SecretType.DATABASE_URL);
    });

    test('should provide proper context for findings', async () => {
        const code = `
            const config = {
                apiKey: "sk-1234567890abcdef1234567890abcdef12345678",
                database: "safe_value"
            };
        `;
        const findings = await detector.scanText(code, 'test.js');
        
        assert.strictEqual(findings.length, 1);
        assert.ok(findings[0].context.includes('apiKey'));
        assert.strictEqual(findings[0].line, 3);
        assert.ok(findings[0].column > 0);
    });
});
