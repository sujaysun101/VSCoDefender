import * as vscode from 'vscode';
import { AutoFixSuggestion, SecretType } from '../types/SecurityTypes';

export class AutoFixer {
    private languageTemplates: Map<string, Map<SecretType, string>> = new Map();

    constructor() {
        this.initializeTemplates();
    }

    private initializeTemplates() {
        // JavaScript/TypeScript templates
        const jsTemplates = new Map<SecretType, string>([
            [SecretType.API_KEY, 'process.env.API_KEY'],
            [SecretType.ACCESS_TOKEN, 'process.env.ACCESS_TOKEN'],
            [SecretType.PASSWORD, 'process.env.PASSWORD'],
            [SecretType.DATABASE_URL, 'process.env.DATABASE_URL'],
            [SecretType.AWS_KEY, 'process.env.AWS_ACCESS_KEY_ID'],
            [SecretType.GITHUB_TOKEN, 'process.env.GITHUB_TOKEN'],
            [SecretType.JWT_TOKEN, 'process.env.JWT_SECRET'],
            [SecretType.OAUTH_SECRET, 'process.env.OAUTH_CLIENT_SECRET']
        ]);

        // Python templates
        const pythonTemplates = new Map<SecretType, string>([
            [SecretType.API_KEY, 'os.getenv("API_KEY")'],
            [SecretType.ACCESS_TOKEN, 'os.getenv("ACCESS_TOKEN")'],
            [SecretType.PASSWORD, 'os.getenv("PASSWORD")'],
            [SecretType.DATABASE_URL, 'os.getenv("DATABASE_URL")'],
            [SecretType.AWS_KEY, 'os.getenv("AWS_ACCESS_KEY_ID")'],
            [SecretType.GITHUB_TOKEN, 'os.getenv("GITHUB_TOKEN")'],
            [SecretType.JWT_TOKEN, 'os.getenv("JWT_SECRET")'],
            [SecretType.OAUTH_SECRET, 'os.getenv("OAUTH_CLIENT_SECRET")']
        ]);

        // Java templates
        const javaTemplates = new Map<SecretType, string>([
            [SecretType.API_KEY, 'System.getenv("API_KEY")'],
            [SecretType.ACCESS_TOKEN, 'System.getenv("ACCESS_TOKEN")'],
            [SecretType.PASSWORD, 'System.getenv("PASSWORD")'],
            [SecretType.DATABASE_URL, 'System.getenv("DATABASE_URL")'],
            [SecretType.AWS_KEY, 'System.getenv("AWS_ACCESS_KEY_ID")'],
            [SecretType.GITHUB_TOKEN, 'System.getenv("GITHUB_TOKEN")'],
            [SecretType.JWT_TOKEN, 'System.getenv("JWT_SECRET")'],
            [SecretType.OAUTH_SECRET, 'System.getenv("OAUTH_CLIENT_SECRET")']
        ]);

        // C# templates
        const csharpTemplates = new Map<SecretType, string>([
            [SecretType.API_KEY, 'Environment.GetEnvironmentVariable("API_KEY")'],
            [SecretType.ACCESS_TOKEN, 'Environment.GetEnvironmentVariable("ACCESS_TOKEN")'],
            [SecretType.PASSWORD, 'Environment.GetEnvironmentVariable("PASSWORD")'],
            [SecretType.DATABASE_URL, 'Environment.GetEnvironmentVariable("DATABASE_URL")'],
            [SecretType.AWS_KEY, 'Environment.GetEnvironmentVariable("AWS_ACCESS_KEY_ID")'],
            [SecretType.GITHUB_TOKEN, 'Environment.GetEnvironmentVariable("GITHUB_TOKEN")'],
            [SecretType.JWT_TOKEN, 'Environment.GetEnvironmentVariable("JWT_SECRET")'],
            [SecretType.OAUTH_SECRET, 'Environment.GetEnvironmentVariable("OAUTH_CLIENT_SECRET")']
        ]);

        // Go templates
        const goTemplates = new Map<SecretType, string>([
            [SecretType.API_KEY, 'os.Getenv("API_KEY")'],
            [SecretType.ACCESS_TOKEN, 'os.Getenv("ACCESS_TOKEN")'],
            [SecretType.PASSWORD, 'os.Getenv("PASSWORD")'],
            [SecretType.DATABASE_URL, 'os.Getenv("DATABASE_URL")'],
            [SecretType.AWS_KEY, 'os.Getenv("AWS_ACCESS_KEY_ID")'],
            [SecretType.GITHUB_TOKEN, 'os.Getenv("GITHUB_TOKEN")'],
            [SecretType.JWT_TOKEN, 'os.Getenv("JWT_SECRET")'],
            [SecretType.OAUTH_SECRET, 'os.Getenv("OAUTH_CLIENT_SECRET")']
        ]);

        this.languageTemplates.set('javascript', jsTemplates);
        this.languageTemplates.set('typescript', jsTemplates);
        this.languageTemplates.set('python', pythonTemplates);
        this.languageTemplates.set('java', javaTemplates);
        this.languageTemplates.set('csharp', csharpTemplates);
        this.languageTemplates.set('go', goTemplates);
    }

    async generateFix(secretValue: string, languageId: string, secretType?: SecretType): Promise<AutoFixSuggestion | null> {
        const detectedType = secretType || this.detectSecretType(secretValue);
        const templates = this.languageTemplates.get(languageId);
        
        if (!templates || !templates.has(detectedType)) {
            return this.generateGenericFix(secretValue, detectedType);
        }

        const template = templates.get(detectedType)!;
        const envVarName = this.generateEnvVarName(detectedType, secretValue);
        const replacement = template.replace(/[A-Z_]+(?="|\))/g, envVarName);

        return {
            replacement,
            description: `Replace ${detectedType} with environment variable`,
            additionalSteps: this.generateAdditionalSteps(envVarName, secretValue, detectedType, languageId),
            confidence: 0.9,
            requiresUserConfirmation: true
        };
    }

    private detectSecretType(secretValue: string): SecretType {
        // AWS patterns
        if (/^AKIA[0-9A-Z]{16}$/.test(secretValue)) {
            return SecretType.AWS_KEY;
        }
        
        // GitHub patterns
        if (/^ghp_[A-Za-z0-9]{36}$/.test(secretValue)) {
            return SecretType.GITHUB_TOKEN;
        }
        
        // JWT patterns
        if (/^eyJ[A-Za-z0-9_-]*\.eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*$/.test(secretValue)) {
            return SecretType.JWT_TOKEN;
        }
        
        // Database URL patterns
        if (/^(mongodb|mysql|postgresql|redis|sqlite):\/\//.test(secretValue)) {
            return SecretType.DATABASE_URL;
        }
        
        // Private key patterns
        if (secretValue.includes('PRIVATE KEY')) {
            return SecretType.PRIVATE_KEY;
        }
        
        // Default to API key for high-entropy strings
        return SecretType.API_KEY;
    }

    private generateEnvVarName(secretType: SecretType, secretValue: string): string {
        const baseNames: Record<SecretType, string> = {
            [SecretType.API_KEY]: 'API_KEY',
            [SecretType.ACCESS_TOKEN]: 'ACCESS_TOKEN',
            [SecretType.PASSWORD]: 'PASSWORD',
            [SecretType.PRIVATE_KEY]: 'PRIVATE_KEY',
            [SecretType.DATABASE_URL]: 'DATABASE_URL',
            [SecretType.AWS_KEY]: 'AWS_ACCESS_KEY_ID',
            [SecretType.GITHUB_TOKEN]: 'GITHUB_TOKEN',
            [SecretType.JWT_TOKEN]: 'JWT_SECRET',
            [SecretType.OAUTH_SECRET]: 'OAUTH_CLIENT_SECRET',
            [SecretType.ENCRYPTION_KEY]: 'ENCRYPTION_KEY',
            [SecretType.CUSTOM]: 'SECRET_KEY'
        };

        let baseName = baseNames[secretType] || 'SECRET_KEY';
        
        // Add service-specific prefix if we can detect it
        const serviceMatch = secretValue.match(/^([a-zA-Z0-9_-]+)[_-]/);
        if (serviceMatch && serviceMatch[1].length < 10) {
            baseName = `${serviceMatch[1].toUpperCase()}_${baseName}`;
        }

        return baseName;
    }

    private generateAdditionalSteps(envVarName: string, secretValue: string, secretType: SecretType, languageId: string): string[] {
        const steps: string[] = [];
        
        // Step 1: Add to environment file
        steps.push(`1. Add to your .env file: ${envVarName}=${secretValue}`);
        
        // Step 2: Load environment variables
        if (languageId === 'javascript' || languageId === 'typescript') {
            steps.push('2. Install dotenv: npm install dotenv');
            steps.push('3. Load environment variables: require("dotenv").config()');
        } else if (languageId === 'python') {
            steps.push('2. Install python-dotenv: pip install python-dotenv');
            steps.push('3. Load environment variables: from dotenv import load_dotenv; load_dotenv()');
            steps.push('4. Import os module: import os');
        } else if (languageId === 'java') {
            steps.push('2. Consider using Spring Boot @Value annotation or System.getenv()');
        }
        
        // Step 3: Security recommendations
        steps.push('4. Add .env to your .gitignore file');
        steps.push('5. Never commit the .env file to version control');
        
        // Step 4: Secret-specific recommendations
        if (secretType === SecretType.AWS_KEY || secretType === SecretType.GITHUB_TOKEN) {
            steps.push('6. **IMPORTANT**: Rotate this secret immediately as it may have been exposed');
            
            if (secretType === SecretType.AWS_KEY) {
                steps.push('7. Rotate AWS credentials in AWS Console > IAM');
            } else if (secretType === SecretType.GITHUB_TOKEN) {
                steps.push('7. Regenerate token in GitHub Settings > Developer settings > Personal access tokens');
            }
        }
        
        if (secretType === SecretType.PRIVATE_KEY) {
            steps.push('6. **CRITICAL**: Generate new key pair immediately');
            steps.push('7. Update all systems that use the public key');
        }

        return steps;
    }

    private generateGenericFix(secretValue: string, secretType: SecretType): AutoFixSuggestion {
        const envVarName = this.generateEnvVarName(secretType, secretValue);
        
        return {
            replacement: `[REDACTED_${secretType.toUpperCase()}]`,
            description: `Replace ${secretType} with placeholder (manual fix required)`,
            additionalSteps: [
                `1. Replace [REDACTED_${secretType.toUpperCase()}] with appropriate environment variable access`,
                `2. Add ${envVarName}=${secretValue} to your environment configuration`,
                '3. Ensure environment variables are loaded in your application',
                '4. Add environment files to .gitignore',
                '5. Consider rotating this secret if it was committed to version control'
            ],
            confidence: 0.6,
            requiresUserConfirmation: true
        };
    }

    async generateBulkFix(secrets: Array<{ value: string; type: SecretType; languageId: string }>): Promise<Map<string, AutoFixSuggestion>> {
        const fixes = new Map<string, AutoFixSuggestion>();
        
        for (const secret of secrets) {
            const fix = await this.generateFix(secret.value, secret.languageId, secret.type);
            if (fix) {
                fixes.set(secret.value, fix);
            }
        }
        
        return fixes;
    }

    async generateConfigurationTemplate(languageId: string): Promise<string> {
        const templates: Record<string, string> = {
            javascript: `// .env
# Add your environment variables here
# Example:
# API_KEY=your_api_key_here
# DATABASE_URL=your_database_url_here

// In your application:
require('dotenv').config();
const apiKey = process.env.API_KEY;`,

            typescript: `// .env
# Add your environment variables here
# Example:
# API_KEY=your_api_key_here
# DATABASE_URL=your_database_url_here

// In your application:
import * as dotenv from 'dotenv';
dotenv.config();

const apiKey: string = process.env.API_KEY || '';`,

            python: `# .env
# Add your environment variables here
# Example:
# API_KEY=your_api_key_here
# DATABASE_URL=your_database_url_here

# In your Python application:
import os
from dotenv import load_dotenv

load_dotenv()
api_key = os.getenv('API_KEY')`,

            java: `# application.properties
# Add your environment variables here
# Example:
# api.key=\${API_KEY}
# database.url=\${DATABASE_URL}

// In your Java application:
String apiKey = System.getenv("API_KEY");`,

            csharp: `// appsettings.json (for development)
{
  "ApiKey": "your_api_key_here"
}

// In production, use environment variables:
// API_KEY=your_api_key_here

// In your C# application:
string apiKey = Environment.GetEnvironmentVariable("API_KEY");`,

            go: `// .env
# Add your environment variables here
# Example:
# API_KEY=your_api_key_here
# DATABASE_URL=your_database_url_here

// In your Go application:
import "os"

apiKey := os.Getenv("API_KEY")`
        };

        return templates[languageId] || templates.javascript;
    }
}
