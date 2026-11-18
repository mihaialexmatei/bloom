using 'app.bicep'

param name = 'ca-bloom-dev'
param database = 'bloom_dev'
param imageTag = readEnvironmentVariable('IMAGE_TAG')
param imageDigest = readEnvironmentVariable('IMAGE_DIGEST', '')
param minReplicas = 0
