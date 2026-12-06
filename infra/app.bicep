targetScope = 'resourceGroup'

// The Bloom app: the container that serves the API and the web app, and a job that fills its
// knowledge base. Deployed by hand (the deploy workflow) on top of the resources from main.bicep.

param location string = resourceGroup().location

param name string = 'ca-bloom'

param database string = 'bloom'

@description('Tag of the bloom-api image in the registry: the commit it was built from.')
param imageTag string

@description('Digest of that image, reported by /version.')
param imageDigest string = ''

@description('0 lets the app sleep when nobody uses it (free, slow first request); 1 keeps it awake.')
@allowed([0, 1])
param minReplicas int = 0

param chatModel string = 'gpt-4.1-mini'
param embeddingModel string = 'text-embedding-3-small'

@description('App id of the "Bloom sign-in" registration in this tenant (infra/signin.sh).')
param signInClientId string

var tags = {
  project: 'bloom'
}
var suffix = take(uniqueString(resourceGroup().id), 6)

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: 'id-bloom-api'
}

resource registry 'Microsoft.ContainerRegistry/registries@2023-07-01' existing = {
  name: 'crbloom${suffix}'
}

resource openai 'Microsoft.CognitiveServices/accounts@2024-10-01' existing = {
  name: 'oai-bloom-${suffix}'
}

resource postgres 'Microsoft.DBforPostgreSQL/flexibleServers@2024-08-01' existing = {
  name: 'psql-bloom-${suffix}'
}

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' existing = {
  name: 'cae-bloom'
}

var image = '${registry.properties.loginServer}/bloom-api:${imageTag}'
var registries = [
  {
    server: registry.properties.loginServer
    identity: identity.id
  }
]
var managedIdentity = {
  type: 'UserAssigned'
  userAssignedIdentities: {
    '${identity.id}': {}
  }
}
// Sign-in with a Howest account: tokens from this tenant for the "Bloom sign-in" app only.
// No BLOOM_DEV_ROUTES: the local dev sign-in must never be switched on here.
var signInAuthority = '${az.environment().authentication.loginEndpoint}${tenant().tenantId}'
var settings = [
  { name: 'BLOOM_AUTH_ISSUER', value: '${signInAuthority}/v2.0' }
  { name: 'BLOOM_AUTH_AUDIENCE', value: signInClientId }
  { name: 'BLOOM_AUTH_JWKS_URL', value: '${signInAuthority}/discovery/v2.0/keys' }
  // Ada's meal, sport and photo readers and the goal planner on the chat model, which also
  // reads images.
  { name: 'BLOOM_MEAL_PARSER', value: 'model' }
  { name: 'BLOOM_SPORT_PARSER', value: 'model' }
  { name: 'BLOOM_PHOTO_PARSER', value: 'model' }
  { name: 'BLOOM_GOAL_PLANNER', value: 'model' }
  { name: 'BLOOM_REVIEW_AGENT', value: 'model' }
  { name: 'BLOOM_BARCODE_LOOKUP', value: 'off' }
  { name: 'BLOOM_FOOD_MATCHER', value: 'meaning' }
  { name: 'BLOOM_EXERCISE_MATCHER', value: 'meaning' }
  { name: 'BLOOM_VISION_MODEL', value: chatModel }
  {
    name: 'BLOOM_DATABASE_URL'
    value: 'postgresql://${identity.name}@${postgres.properties.fullyQualifiedDomainName}:5432/${database}?sslmode=require'
  }
  { name: 'BLOOM_DATABASE_ENTRA', value: 'true' }
  // Tells the Azure SDK which managed identity to sign in with.
  { name: 'AZURE_CLIENT_ID', value: identity.properties.clientId }
  { name: 'BLOOM_LLM_PROVIDER', value: 'azure' }
  { name: 'BLOOM_LLM_BASE_URL', value: openai.properties.endpoint }
  { name: 'BLOOM_CHAT_MODEL', value: chatModel }
  { name: 'BLOOM_EMBEDDING_MODEL', value: embeddingModel }
  { name: 'BLOOM_IMAGE_DIGEST', value: imageDigest }
  { name: 'BLOOM_MCP_HOSTS', value: '["${name}.${environment.properties.defaultDomain}"]' }
]

resource app 'Microsoft.App/containerApps@2024-03-01' = {
  name: name
  location: location
  tags: tags
  identity: managedIdentity
  properties: {
    environmentId: environment.id
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: 8000
        allowInsecure: false
      }
      registries: registries
    }
    template: {
      containers: [
        {
          name: 'api'
          image: image
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
          env: settings
          probes: [
            {
              // The container migrates the database before it listens: allow two minutes.
              type: 'Startup'
              httpGet: { path: '/health', port: 8000 }
              periodSeconds: 5
              failureThreshold: 24
            }
            {
              type: 'Liveness'
              httpGet: { path: '/health', port: 8000 }
              periodSeconds: 30
            }
          ]
        }
      ]
      scale: {
        minReplicas: minReplicas
        maxReplicas: 1
      }
    }
  }
}

// Started by hand (the ingest workflow). It embeds the sources with a paid model, about one cent
// for the whole knowledge base, and costs nothing while it is not running.
resource ingest 'Microsoft.App/jobs@2024-03-01' = {
  name: '${name}-ingest'
  location: location
  tags: tags
  identity: managedIdentity
  properties: {
    environmentId: environment.id
    workloadProfileName: 'Consumption'
    configuration: {
      triggerType: 'Manual'
      replicaTimeout: 1800
      replicaRetryLimit: 0
      registries: registries
    }
    template: {
      containers: [
        {
          name: 'ingest'
          image: image
          command: ['python', '-m', 'bloom.ingest']
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
          env: concat(settings, [
            { name: 'BLOOM_SNAPSHOT_DIR', value: '/tmp/snapshots' }
          ])
        }
      ]
    }
  }
}

output url string = 'https://${app.properties.configuration.ingress.fqdn}'
output ingestJob string = ingest.name
