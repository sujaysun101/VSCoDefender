import * as assert from 'assert';
import { ExtensionScanner } from '../../scanners/ExtensionScanner';

suite('ExtensionScanner Tests', () => {
    let scanner: ExtensionScanner;

    setup(() => {
        scanner = new ExtensionScanner();
    });

    test('should create ExtensionScanner instance', () => {
        assert.ok(scanner);
        assert.ok(scanner instanceof ExtensionScanner);
    });

    test('should have scanInstalledExtensions method', () => {
        assert.ok(typeof scanner.scanInstalledExtensions === 'function');
    });

    // More comprehensive tests would require mocking VS Code extensions
    // For now, we verify the basic structure is working
});
