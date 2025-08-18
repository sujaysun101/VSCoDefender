import { SecretPattern, SecretType, Severity } from '../types/SecurityTypes';

// Centralized secret pattern definitions (no vscode dependency)
export const defaultPatterns: SecretPattern[] = [
  // AWS
  {
    name: 'AWS Access Key ID',
    regex: /AKIA[0-9A-Z]{16}/gi,
    type: SecretType.AWS_KEY,
    severity: Severity.HIGH,
    description: 'AWS Access Key ID detected',
    keywords: ['aws','amazon','access','key']
  },
  {
    name: 'AWS Secret Access Key',
    regex: /aws_secret_access_key\s*=\s*[A-Za-z0-9\/+=]{40}/gi,
    type: SecretType.AWS_KEY,
    severity: Severity.CRITICAL,
    description: 'AWS Secret Access Key detected'
  },
  // GitHub
  {
    name: 'GitHub Personal Access Token',
    regex: /ghp_[A-Za-z0-9]{36}/gi,
    type: SecretType.GITHUB_TOKEN,
    severity: Severity.HIGH,
    description: 'GitHub Personal Access Token detected'
  },
  {
    name: 'GitHub OAuth Token',
    regex: /gho_[A-Za-z0-9]{36}/gi,
    type: SecretType.GITHUB_TOKEN,
    severity: Severity.HIGH,
    description: 'GitHub OAuth Token detected'
  },
  // Generic API Key
  {
    name: 'Generic API Key',
    regex: /(?:api[_-]?key|apikey|api[_-]?secret)\s*[:=]\s*["']?([A-Za-z0-9\-_]{20,})["']?/gi,
    type: SecretType.API_KEY,
    severity: Severity.MEDIUM,
    description: 'Potential API key detected',
    entropyThreshold: 4.0
  },
  // Vendor-specific
  { name: 'Stripe Live Secret Key', regex: /sk_live_[A-Za-z0-9]{16,}/gi, type: SecretType.API_KEY, severity: Severity.HIGH, description: 'Stripe live secret key detected', keywords: ['stripe'] },
  { name: 'Stripe Test Secret Key', regex: /sk_test_[A-Za-z0-9]{16,}/gi, type: SecretType.API_KEY, severity: Severity.MEDIUM, description: 'Stripe test secret key detected', keywords: ['stripe'] },
  { name: 'OpenAI API Key', regex: /sk-(?:live|test|proj)?-[A-Za-z0-9]{20,}/gi, type: SecretType.API_KEY, severity: Severity.HIGH, description: 'OpenAI style API key detected', keywords: ['openai'] },
  { name: 'Twilio Account SID', regex: /AC[a-f0-9]{32}/gi, type: SecretType.API_KEY, severity: Severity.HIGH, description: 'Twilio Account SID detected', keywords: ['twilio'] },
  { name: 'SendGrid API Key', regex: /SG\.[A-Za-z0-9_\-]{16,}\.[A-Za-z0-9_\-]{16,}/gi, type: SecretType.API_KEY, severity: Severity.HIGH, description: 'SendGrid API key detected', keywords: ['sendgrid'] },
  { name: 'Slack Bot Token', regex: /xoxb-[0-9]{11}-[0-9]{11}-[A-Za-z0-9]{24}/gi, type: SecretType.ACCESS_TOKEN, severity: Severity.HIGH, description: 'Slack bot token detected', keywords: ['slack'] },
  { name: 'Google API Key', regex: /AIza[0-9A-Za-z\-_]{35}/gi, type: SecretType.API_KEY, severity: Severity.MEDIUM, description: 'Google API key detected', keywords: ['google'] },
  // JWT
  { name: 'JWT Token', regex: /eyJ[A-Za-z0-9_-]*\.eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*/gi, type: SecretType.JWT_TOKEN, severity: Severity.MEDIUM, description: 'JWT token detected' },
  // DB URLs
  { name: 'Database Connection String', regex: /(mongodb|mysql|postgresql|redis|sqlite):\/\/[^\s'"<>]+/gi, type: SecretType.DATABASE_URL, severity: Severity.HIGH, description: 'Database connection string detected' },
  // Private Keys
  { name: 'RSA Private Key', regex: /-----BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY-----[\s\S]*?-----END\s+(?:RSA\s+)?PRIVATE\s+KEY-----/gi, type: SecretType.PRIVATE_KEY, severity: Severity.CRITICAL, description: 'RSA private key detected' },
  // Passwords
  { name: 'Hardcoded Password', regex: /(?:password|passwd|pwd)\s*[:=]\s*["']([^"'\s]{8,})["']/gi, type: SecretType.PASSWORD, severity: Severity.HIGH, description: 'Hardcoded password detected', entropyThreshold: 3.0 },
  // OAuth
  { name: 'OAuth Client Secret', regex: /(?:client[_-]?secret|oauth[_-]?secret)\s*[:=]\s*["']?([A-Za-z0-9\-_]{20,})["']?/gi, type: SecretType.OAUTH_SECRET, severity: Severity.HIGH, description: 'OAuth client secret detected' },
  // High entropy
  { name: 'High Entropy String', regex: /[A-Za-z0-9+/=]{40,}/g, type: SecretType.CUSTOM, severity: Severity.MEDIUM, description: 'High entropy string (potential secret)', entropyThreshold: 4.5 }
];
