# 🛡️ Security Whisperer - Testing Guide

## 🎯 IMDS URL Fix - RESOLVED!

**Issue:** The URL `http://169.254.169.254/metadata/instance/compute` was being incorrectly flagged as a security issue.

**Solution:** Added IMDS (Instance Metadata Service) URLs to the false positive filters in `SecretDetector.ts`:
```typescript
// Added to isFalsePositive() method:
/169\.254\.169\.254|metadata.*instance/i
```

**Test File:** `test-imds-urls.js` - This file contains IMDS URLs that should NOT trigger warnings, plus real secrets that SHOULD still be detected.

## How to Test the Extension

### 1. Launch Extension Development Host
1. Open VS Code with the Security Whisperer project
2. Press **F5** to launch a new Extension Development Host window
   - This compiles and runs the extension in debug mode
   - A new VS Code window will open with the extension loaded

### 2. Testing Features

#### A. Real-time Secret Detection
1. In the Extension Development Host, open the `test-secrets.js` file
2. You should see:
   - Red squiggly underlines on detected secrets
   - Warning messages in the Problems panel
   - Security issues highlighted in the editor

#### B. Security Dashboard
1. Press **Ctrl+Shift+P** to open Command Palette
2. Run: **Security Whisperer: Open Dashboard**
3. The dashboard should show:
   - Summary of detected secrets
   - Extension security analysis
   - Risk assessment charts
   - Export options

#### C. Tree View (Sidebar)
1. Look for "Security Whisperer" in the Activity Bar (sidebar)
2. Click to expand and see:
   - Detected secrets grouped by file
   - Extension security issues
   - Quick action buttons

#### D. Auto-Fix Capabilities
1. Right-click on a detected secret in the editor
2. Select **"Quick Fix"** or press **Ctrl+.**
3. Choose **"Replace with environment variable"**
4. The secret should be replaced with `process.env.VARIABLE_NAME`

#### E. Extension Scanner
1. Press **Ctrl+Shift+P**
2. Run: **Security Whisperer: Scan Extensions**
3. View results in:
   - Output panel
   - Security dashboard
   - Tree view

#### F. Git Hooks (if in a git repository)
1. Press **Ctrl+Shift+P**
2. Run: **Security Whisperer: Install Git Hooks**
3. Try to commit the `test-secrets.js` file
4. The commit should be blocked with a security warning

#### G. Manual File Scanning
1. Press **Ctrl+Shift+P**
2. Run: **Security Whisperer: Scan Current File**
3. View detailed results in the Output panel

### 3. Configuration Testing
1. Go to Settings (**Ctrl+,**)
2. Search for "Security Whisperer"
3. Test different configurations:
   - Enable/disable real-time scanning
   - Adjust sensitivity levels
   - Configure ignored patterns
   - Set custom secret patterns

### 4. Testing with Different File Types
Create test files with various extensions:
- `.js`, `.ts`, `.py`, `.java`, `.cs`, `.php`
- `.env`, `.config`, `.yaml`, `.json`
- Test that secrets are detected across all supported file types

### 5. Performance Testing
1. Open a large project with many files
2. Enable real-time scanning
3. Verify the extension doesn't slow down VS Code significantly
4. Check memory usage in Task Manager

### 6. Expected Results

#### ✅ Should Detect:
- AWS access keys and secret keys
- GitHub personal access tokens
- Database connection strings
- JWT tokens
- Private keys (RSA, SSH)
- API keys (OpenAI, Stripe, Twilio, etc.)
- High entropy strings
- Hardcoded passwords

#### ✅ Should NOT Detect:
- Environment variable references (`process.env.API_KEY`)
- Placeholder text ("YOUR_API_KEY_HERE")
- Example/fake keys in documentation
- Short test strings
- Comments explaining secrets

### 7. Troubleshooting

#### Extension Not Loading:
- Check the Developer Console (Help → Toggle Developer Tools)
- Look for error messages in the console
- Verify TypeScript compilation succeeded

#### Secrets Not Detected:
- Check if real-time scanning is enabled in settings
- Verify the file type is supported
- Check the Output panel for Security Whisperer logs

#### Performance Issues:
- Disable real-time scanning for large files
- Adjust the scanning sensitivity in settings
- Check if other extensions are conflicting

### 8. Debug Information

#### Output Panel:
- Select "Security Whisperer" from the dropdown
- View detailed logs and scan results

#### Developer Console:
- Press **F12** or **Ctrl+Shift+I**
- Check for JavaScript errors or warnings

#### Extension Host Log:
- Check Help → Show All Commands → "Developer: Show Running Extensions"
- Look for Security Whisperer status and errors

## Next Steps After Testing

1. **Package the Extension:**
   ```bash
   npm install -g vsce
   vsce package
   ```

2. **Install Locally:**
   ```bash
   code --install-extension security-whisperer-0.0.1.vsix
   ```

3. **Publish to Marketplace:**
   ```bash
   vsce publish
   ```

## Test Checklist

- [ ] Extension loads without errors
- [ ] Real-time scanning works in editor
- [ ] Dashboard opens and shows data
- [ ] Tree view displays security issues
- [ ] Auto-fix replaces secrets with env vars
- [ ] Extension scanner analyzes installed extensions
- [ ] Git hooks prevent commits with secrets
- [ ] Configuration settings work properly
- [ ] Performance is acceptable
- [ ] All supported file types work
