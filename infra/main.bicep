targetScope = 'resourceGroup'

@description('Region for every resource except Postgres. The subscription policy allows only a few EU regions.')
param location string = resourceGroup().location

@description('Region for the Postgres server. It can differ from the rest: a server size that the listing shows as available can still be refused in one region when the server is created.')
param postgresLocation string = location

@description('Entra user who administers Postgres.')
param postgresAdmin entraUser

@description('Model deployments on the Azure OpenAI account.')
param models modelDeployment[]

@description('Monthly budget in the billing currency, with alerts at 80% spent and 100% forecast.')
param budget budgetSettings

@description('Entra object ids of developers who may call the Azure OpenAI models from their own machine (in addition to the Postgres admin).')
param developerIds string[] = []

type entraUser = {
  objectId: string
  login: string
}

type modelDeployment = {
  name: string
  version: string
  @description('Thousands of tokens per minute.')
  capacity: int
}

type budgetSettings = {
  amount: int
  @description('First day of a month, yyyy-MM-dd.')
  startDate: string
  contactEmails: string[]
}

var tags = {
  project: 'bloom'
}
var suffix = take(uniqueString(resourceGroup().id), 6)

resource apiIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-bloom-api'
  location: location
  tags: tags
}

module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  params: {
    name: 'log-bloom'
    location: location
    tags: tags
  }
}

module registry 'modules/registry.bicep' = {
  name: 'registry'
  params: {
    name: 'crbloom${suffix}'
    location: location
    tags: tags
    pullIdentityName: apiIdentity.name
  }
}

module openai 'modules/openai.bicep' = {
  name: 'openai'
  params: {
    name: 'oai-bloom-${suffix}'
    location: location
    tags: tags
    models: models
    userIdentityName: apiIdentity.name
    developerIds: union([postgresAdmin.objectId], developerIds)
  }
}

module postgres 'modules/postgres.bicep' = {
  name: 'postgres'
  params: {
    name: 'psql-bloom-${suffix}'
    location: postgresLocation
    tags: tags
    adminObjectId: postgresAdmin.objectId
    adminLogin: postgresAdmin.login
    appIdentityName: apiIdentity.name
    appIdentityPrincipalId: apiIdentity.properties.principalId
  }
}

module environment 'modules/environment.bicep' = {
  name: 'environment'
  params: {
    name: 'cae-bloom'
    location: location
    tags: tags
    workspaceName: monitoring.outputs.name
  }
}

resource monthlyBudget 'Microsoft.Consumption/budgets@2023-11-01' = {
  name: 'bloom-monthly'
  properties: {
    category: 'Cost'
    amount: budget.amount
    timeGrain: 'Monthly'
    timePeriod: {
      startDate: budget.startDate
    }
    notifications: {
      actual80: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: budget.contactEmails
      }
      forecast100: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: budget.contactEmails
      }
    }
  }
}

output apiIdentityClientId string = apiIdentity.properties.clientId
output registryLoginServer string = registry.outputs.loginServer
output openaiEndpoint string = openai.outputs.endpoint
output postgresHost string = postgres.outputs.host
output environmentId string = environment.outputs.id
