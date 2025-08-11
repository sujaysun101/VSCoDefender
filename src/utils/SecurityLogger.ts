import * as vscode from 'vscode';

export class SecurityLogger {
    private outputChannel: vscode.OutputChannel;
    private logLevel: LogLevel = LogLevel.INFO;

    constructor() {
        this.outputChannel = vscode.window.createOutputChannel('Security Whisperer');
    }

    setLogLevel(level: LogLevel) {
        this.logLevel = level;
    }

    debug(message: string, ...args: any[]) {
        if (this.logLevel <= LogLevel.DEBUG) {
            this.log('DEBUG', message, ...args);
        }
    }

    info(message: string, ...args: any[]) {
        if (this.logLevel <= LogLevel.INFO) {
            this.log('INFO', message, ...args);
        }
    }

    warn(message: string, ...args: any[]) {
        if (this.logLevel <= LogLevel.WARN) {
            this.log('WARN', message, ...args);
        }
    }

    error(message: string, error?: Error, ...args: any[]) {
        if (this.logLevel <= LogLevel.ERROR) {
            this.log('ERROR', message, error?.stack || error?.message || '', ...args);
        }
    }

    private log(level: string, message: string, ...args: any[]) {
        const timestamp = new Date().toISOString();
        const logMessage = `[${timestamp}] [${level}] ${message}`;
        
        if (args.length > 0) {
            this.outputChannel.appendLine(`${logMessage} ${JSON.stringify(args)}`);
        } else {
            this.outputChannel.appendLine(logMessage);
        }

        // Also log to console for development
        console.log(logMessage, ...args);
    }

    show() {
        this.outputChannel.show();
    }

    dispose() {
        this.outputChannel.dispose();
    }
}

export enum LogLevel {
    DEBUG = 0,
    INFO = 1,
    WARN = 2,
    ERROR = 3
}

// Singleton instance
export const logger = new SecurityLogger();
