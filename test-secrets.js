// 🛡️ Security Whisperer Test File
// This file contains various types of secrets to test detection capabilities

// ❌ AWS Credentials (will be detected)
const awsAccessKey = "AKIAIOSFODNN7EXAMPLE";
const awsSecretKey = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";

// ❌ GitHub Personal Access Token (will be detected)
const githubToken = "ghp_1234567890abcdef1234567890abcdef123456";

// ❌ OpenAI API Key (will be detected)
const openaiKey = "sk-1234567890abcdef1234567890abcdef12345678";

// ❌ Database Connection String (will be detected)
const mongoUrl = "mongodb://admin:password123@cluster0.mongodb.net/myapp";
const postgresUrl = "postgresql://user:secretpassword@localhost:5432/mydb";

// ❌ Hardcoded Password (will be detected)
const userPassword = "supersecretpassword123";
const adminPass = "admin123!@#";

// ❌ JWT Token (will be detected)
const jwtToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";

// ❌ OAuth Client Secret (will be detected)
const oauthSecret = "client_secret_1234567890abcdef1234567890abcdef";

// ❌ Private Key (will be detected)
const privateKey = `-----BEGIN RSA PRIVATE KEY-----
MIIEpAIBAAKCAQEA1234567890abcdef1234567890abcdef1234567890abcdef
1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef
-----END RSA PRIVATE KEY-----`;

// ❌ High Entropy String (might be detected)
const suspiciousString = "aB3xK9mP2qR7sT1vY5wZ8cD6fG4hJ0lN3pQ2sR5uX8zA";

// ❌ API Keys with various patterns
const twilioSid = "AC_REDACTED_FOR_TESTS";
const stripeKey = "sk_test_1234567890abcdef1234567890abcdef";
const sendgridKey = "SG.1234567890abcdef1234567890abcdef.1234567890abcdef1234567890abcdef";

// ✅ Safe Examples (should NOT be detected)
const safeApiKey = process.env.API_KEY;
const safeDbUrl = process.env.DATABASE_URL;
const placeholder = "YOUR_API_KEY_HERE";
const example = "sk-example_fake_key_for_documentation_only";
const testKey = "test_key_123"; // Too short and obvious test

// ✅ Configuration examples (safe patterns)
const config = {
  apiKey: process.env.OPENAI_API_KEY,
  dbUrl: process.env.MONGO_CONNECTION_STRING,
  jwtSecret: process.env.JWT_SECRET
};

// ❌ Common mistake - credentials in comments
// const realApiKey = "sk-proj-1234567890abcdef1234567890abcdef12345678"; // Don't do this!

// ❌ Environment file simulation (should be detected if this were a .env file)
const envLikeContent = `
API_KEY=sk-1234567890abcdef1234567890abcdef12345678
DB_PASSWORD=supersecretpassword
GITHUB_TOKEN=ghp_1234567890abcdef1234567890abcdef123456
`;

// ✅ Best practices examples
class SecurityExample {
  constructor() {
    // ✅ Correct way to handle secrets
    this.apiKey = process.env.API_KEY || '';
    this.dbPassword = process.env.DB_PASSWORD || '';
    
    if (!this.apiKey) {
      throw new Error('API_KEY environment variable is required');
    }
  }

  // ❌ Wrong way (hardcoded secret)
  getWrongApiKey() {
    return "sk-1234567890abcdef1234567890abcdef12345678";
  }

  // ✅ Right way (environment variable)
  getRightApiKey() {
    return process.env.API_KEY;
  }
}

// Test different languages/frameworks
export default {
  // Python-style
  python_example: 'os.getenv("API_KEY")',
  
  // Java-style  
  java_example: 'System.getenv("API_KEY")',
  
  // C#-style
  csharp_example: 'Environment.GetEnvironmentVariable("API_KEY")',
  
  // Go-style
  go_example: 'os.Getenv("API_KEY")'
};

/* 
🛡️ Security Whisperer should detect:
- 15+ different types of secrets and credentials
- Various API key patterns
- Database connection strings  
- Authentication tokens
- Private keys
- High entropy strings

And should NOT flag:
- Environment variable references
- Placeholder text
- Test/example values
- Comments explaining security
*/
