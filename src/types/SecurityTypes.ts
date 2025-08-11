import * as vscode from 'vscode';

export interface SecretFinding {
    id: string;
    type: SecretType;
    value: string;
    filePath: string;
    line: number;
    column: number;
    range: vscode.Range;
    severity: Severity;
    confidence: number;
    rule: string;
    context: string;
    isIgnored: boolean;
    detectionTime: Date;
}

export interface ExtensionFinding {
    id: string;
    extensionId: string;
    displayName: string;
    version: string;
    riskScore: number;
    riskFactors: RiskFactor[];
    permissions: string[];
    networkActivity: NetworkActivity[];
    fileSystemAccess: FileSystemAccess[];
    suspiciousPatterns: SuspiciousPattern[];
    lastScanned: Date;
}

export interface AutoFixSuggestion {
    replacement: string;
    description: string;
    additionalSteps: string[];
    confidence: number;
    requiresUserConfirmation: boolean;
}

export interface SecurityReport {
    id: string;
    timestamp: Date;
    secrets: SecretFinding[];
    extensions: ExtensionFinding[];
    summary: SecuritySummary;
}

export interface SecuritySummary {
    totalSecrets: number;
    criticalSecrets: number;
    riskyExtensions: number;
    overallRiskScore: number;
    recommendations: string[];
}

export enum SecretType {
    API_KEY = 'api_key',
    ACCESS_TOKEN = 'access_token',
    PASSWORD = 'password',
    PRIVATE_KEY = 'private_key',
    DATABASE_URL = 'database_url',
    AWS_KEY = 'aws_key',
    GITHUB_TOKEN = 'github_token',
    JWT_TOKEN = 'jwt_token',
    OAUTH_SECRET = 'oauth_secret',
    ENCRYPTION_KEY = 'encryption_key',
    CUSTOM = 'custom'
}

export enum Severity {
    LOW = 'low',
    MEDIUM = 'medium',
    HIGH = 'high',
    CRITICAL = 'critical'
}

export interface RiskFactor {
    type: RiskFactorType;
    description: string;
    severity: Severity;
    evidence: string[];
}

export enum RiskFactorType {
    SUSPICIOUS_CODE = 'suspicious_code',
    NETWORK_ACCESS = 'network_access',
    FILE_SYSTEM_ACCESS = 'file_system_access',
    PROCESS_EXECUTION = 'process_execution',
    OBFUSCATED_CODE = 'obfuscated_code',
    EXTERNAL_DEPENDENCIES = 'external_dependencies',
    PERMISSIONS_ESCALATION = 'permissions_escalation',
    DATA_EXFILTRATION = 'data_exfiltration'
}

export interface NetworkActivity {
    url: string;
    method: string;
    headers?: Record<string, string>;
    suspicious: boolean;
    reason?: string;
}

export interface FileSystemAccess {
    path: string;
    operation: 'read' | 'write' | 'execute';
    suspicious: boolean;
    reason?: string;
}

export interface SuspiciousPattern {
    pattern: string;
    description: string;
    severity: Severity;
    matches: PatternMatch[];
}

export interface PatternMatch {
    filePath: string;
    line: number;
    context: string;
}

export interface SecretPattern {
    name: string;
    regex: RegExp;
    type: SecretType;
    severity: Severity;
    description: string;
    entropyThreshold?: number;
    keywords?: string[];
}

export interface IgnoredSecret {
    filePath: string;
    secretHash: string;
    range: vscode.Range;
    reason?: string;
    timestamp: Date;
}

export interface SecurityConfiguration {
    enableRealTimeScanning: boolean;
    scanOnSave: boolean;
    extensionRiskThreshold: number;
    autoFixSecrets: boolean;
    customSecretPatterns: string[];
    ignoredPaths: string[];
    notificationLevel: Severity;
}
