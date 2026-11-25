using 'app.bicep'

param imageTag = readEnvironmentVariable('IMAGE_TAG')
param imageDigest = readEnvironmentVariable('IMAGE_DIGEST', '')
// Awake until the final defense, so no one waits for a cold start (about EUR 2 to 5 for ten days).
param minReplicas = 1
param signInClientId = 'e7500976-9b62-4273-a6d4-66639f5abcfe'
