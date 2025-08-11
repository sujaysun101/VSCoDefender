// Sample code to test IMDS URL detection
// This file contains IMDS URLs that should NOT be flagged as secrets

const imdsUrl = "http://169.254.169.254/metadata/instance/compute";
const azureImds = "http://169.254.169.254/metadata/instance?api-version=2021-02-01";

// This should also NOT be flagged
fetch("http://169.254.169.254/metadata/instance/compute");

// But this SHOULD be flagged as a real secret
const realApiKey = "sk-1234567890abcdef1234567890abcdef12345678";
const awsKey = "AKIA1234567890ABCDEF";
