param name string
param location string
param tags object
param models {
  name: string
  version: string
  capacity: int
}[]

@description('Managed identity that calls the models.')
param userIdentityName string

@description('Entra users who may call the models from their own machine.')
param developerIds string[] = []

var openaiUserRoleId = '5e0bd9bd-7b93-4f28-af87-19fc36ad61bd'

resource userIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: userIdentityName
}

resource account 'Microsoft.CognitiveServices/accounts@2024-10-01' = {
  name: name
  location: location
  tags: tags
  kind: 'OpenAI'
  sku: {
    name: 'S0'
  }
  properties: {
    customSubDomainName: name
    disableLocalAuth: true
    publicNetworkAccess: 'Enabled'
  }
}

// The account accepts one deployment change at a time.
@batchSize(1)
resource deployments 'Microsoft.CognitiveServices/accounts/deployments@2024-10-01' = [
  for model in models: {
    parent: account
    name: model.name
    sku: {
      name: 'DataZoneStandard'
      capacity: model.capacity
    }
    properties: {
      model: {
        format: 'OpenAI'
        name: model.name
        version: model.version
      }
      versionUpgradeOption: 'NoAutoUpgrade'
    }
  }
]

resource openaiUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(account.id, userIdentity.id, openaiUserRoleId)
  scope: account
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', openaiUserRoleId)
    principalId: userIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

resource openaiDeveloper 'Microsoft.Authorization/roleAssignments@2022-04-01' = [
  for id in developerIds: {
    name: guid(account.id, id, openaiUserRoleId)
    scope: account
    properties: {
      roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', openaiUserRoleId)
      principalId: id
      principalType: 'User'
    }
  }
]

output endpoint string = account.properties.endpoint
