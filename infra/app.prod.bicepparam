using 'app.bicep'

param name = 'ca-bloom'
param database = 'bloom'
param imageTag = readEnvironmentVariable('IMAGE_TAG')
param imageDigest = readEnvironmentVariable('IMAGE_DIGEST', '')
param minReplicas = 0
