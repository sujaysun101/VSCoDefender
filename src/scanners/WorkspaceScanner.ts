import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { glob } from 'glob';
import { SecretDetector } from '../detectors/SecretDetector';
import { SecretFinding } from '../types/SecurityTypes';

export class WorkspaceScanner {
    private secretDetector: SecretDetector;
    private readonly SCAN_PATTERNS = [
        '**/*.{js,ts,jsx,tsx,py,java,go,rs,php,rb,cs,cpp,c,h}',
        '**/.env*',
        '**/config/*.{json,yaml,yml,toml,ini}',
        '**/*.{json,yaml,yml,toml,ini}',
        '**/*.sh',
        '**/*.ps1',
        '**/*.bat'
    ];
    
    private readonly EXCLUDE_PATTERNS = [
        '**/node_modules/**',
        '**/vendor/**',
        '**/build/**',
        '**/dist/**',
        '**/target/**',
        '**/.git/**',
        '**/*.min.js',
        '**/*.bundle.js',
        '**/coverage/**',
        '**/.nyc_output/**'
    ];

    constructor(secretDetector: SecretDetector) {
        this.secretDetector = secretDetector;
    }

    async scanWorkspace(
        progress?: vscode.Progress<{ message?: string; increment?: number }>,
        token?: vscode.CancellationToken
    ): Promise<SecretFinding[]> {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) {
            return [];
        }

        const allFindings: SecretFinding[] = [];
        
        for (const folder of workspaceFolders) {
            if (token?.isCancellationRequested) {
                break;
            }

            progress?.report({ message: `Scanning ${folder.name}...` });
            
            const folderFindings = await this.scanFolder(folder.uri.fsPath, progress, token);
            allFindings.push(...folderFindings);
        }

        return allFindings;
    }

    private async scanFolder(
        folderPath: string,
        progress?: vscode.Progress<{ message?: string; increment?: number }>,
        token?: vscode.CancellationToken
    ): Promise<SecretFinding[]> {
        const findings: SecretFinding[] = [];
        
        try {
            const files = await this.getFilesToScan(folderPath);
            progress?.report({ message: `Found ${files.length} files to scan...` });

            for (let i = 0; i < files.length; i++) {
                if (token?.isCancellationRequested) {
                    break;
                }

                const file = files[i];
                const relativePath = path.relative(folderPath, file);
                
                progress?.report({ 
                    message: `Scanning ${relativePath}...`,
                    increment: (100 / files.length)
                });

                try {
                    const fileFindings = await this.scanFile(file);
                    findings.push(...fileFindings);
                } catch (error) {
                    console.error(`Error scanning file ${file}:`, error);
                }
            }
        } catch (error) {
            console.error(`Error scanning folder ${folderPath}:`, error);
        }

        return findings;
    }

    private async getFilesToScan(folderPath: string): Promise<string[]> {
        const allFiles: string[] = [];
        
        for (const pattern of this.SCAN_PATTERNS) {
            try {
                const files = await glob(pattern, {
                    cwd: folderPath,
                    absolute: true,
                    ignore: this.EXCLUDE_PATTERNS,
                    nodir: true,
                    dot: true // Include .env files
                });
                allFiles.push(...files);
            } catch (error) {
                console.error(`Error globbing pattern ${pattern}:`, error);
            }
        }

        // Remove duplicates and filter by size (avoid huge files)
        const uniqueFiles = [...new Set(allFiles)];
        const filteredFiles: string[] = [];

        for (const file of uniqueFiles) {
            try {
                const stat = fs.statSync(file);
                // Skip files larger than 1MB to avoid memory issues
                if (stat.size < 1024 * 1024) {
                    filteredFiles.push(file);
                }
            } catch (error) {
                // Skip files that can't be accessed
                continue;
            }
        }

        return filteredFiles;
    }

    private async scanFile(filePath: string): Promise<SecretFinding[]> {
        try {
            // Check if file is binary
            if (await this.isBinaryFile(filePath)) {
                return [];
            }

            return await this.secretDetector.scanFile(filePath);
        } catch (error) {
            console.error(`Error scanning file ${filePath}:`, error);
            return [];
        }
    }

    private async isBinaryFile(filePath: string): Promise<boolean> {
        try {
            const buffer = fs.readFileSync(filePath);
            const sample = buffer.slice(0, 512);
            
            // Check for null bytes (common in binary files)
            for (let i = 0; i < sample.length; i++) {
                if (sample[i] === 0) {
                    return true;
                }
            }
            
            return false;
        } catch (error) {
            return true; // Assume binary if we can't read it
        }
    }

    async scanStagedFiles(): Promise<SecretFinding[]> {
        try {
            const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
            if (!workspaceFolder) {
                return [];
            }

            // Get staged files using git
            const { spawn } = require('child_process');
            const gitProcess = spawn('git', ['diff', '--cached', '--name-only'], {
                cwd: workspaceFolder.uri.fsPath
            });

            let output = '';
            gitProcess.stdout.on('data', (data: Buffer) => {
                output += data.toString();
            });

            return new Promise((resolve, reject) => {
                gitProcess.on('close', async (code: number) => {
                    if (code !== 0) {
                        resolve([]); // No git repo or no staged files
                        return;
                    }

                    const stagedFiles = output
                        .trim()
                        .split('\n')
                        .filter(file => file.length > 0)
                        .map(file => path.join(workspaceFolder.uri.fsPath, file));

                    const findings: SecretFinding[] = [];
                    for (const file of stagedFiles) {
                        try {
                            const fileFindings = await this.scanFile(file);
                            findings.push(...fileFindings);
                        } catch (error) {
                            console.error(`Error scanning staged file ${file}:`, error);
                        }
                    }

                    resolve(findings);
                });

                gitProcess.on('error', () => {
                    resolve([]); // Git not available
                });
            });
        } catch (error) {
            console.error('Error scanning staged files:', error);
            return [];
        }
    }

    async scanSpecificFiles(filePaths: string[]): Promise<SecretFinding[]> {
        const findings: SecretFinding[] = [];
        
        for (const filePath of filePaths) {
            try {
                const fileFindings = await this.scanFile(filePath);
                findings.push(...fileFindings);
            } catch (error) {
                console.error(`Error scanning file ${filePath}:`, error);
            }
        }

        return findings;
    }

    async quickScanActiveFile(): Promise<SecretFinding[]> {
        const activeEditor = vscode.window.activeTextEditor;
        if (!activeEditor) {
            return [];
        }

        const document = activeEditor.document;
        return await this.secretDetector.scanText(document.getText(), document.uri.fsPath);
    }
}
