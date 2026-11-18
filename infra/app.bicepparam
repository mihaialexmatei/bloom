using 'app.bicep'

param imageTag = readEnvironmentVariable('IMAGE_TAG')
param imageDigest = readEnvironmentVariable('IMAGE_DIGEST', '')
param minReplicas = 0
