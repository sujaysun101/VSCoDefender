// Test file to verify IMDS URL detection
// This should NOT trigger any secret detection warnings

const AWS_IMDS_URL = "http://169.254.169.254/metadata/instance/compute";
const AZURE_IMDS_URL = "http://169.254.169.254/metadata/instance?api-version=2021-02-01";

// These URLs are commonly used for cloud instance metadata
// and should not be flagged as secrets

function getInstanceMetadata() {
    return fetch(AWS_IMDS_URL);
}

function getAzureMetadata() {
    return fetch(AZURE_IMDS_URL);
}

// These SHOULD still be detected as secrets:
const realApiKey = "sk-1234567890abcdef1234567890abcdef12345678";
const awsAccessKey = "AKIAIOSFODNN7EXAMPLE";

console.log("Testing IMDS URL detection...");
