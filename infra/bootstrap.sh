#!/usr/bin/env bash
# One-time setup that CI cannot do for itself: the resource group, the identity GitHub Actions
# deploys with, its permissions, and the repository variables and environment that use it.
# Run by the subscription owner, logged in to Azure (az) and GitHub (gh). Safe to re-run.
set -euo pipefail

SUBSCRIPTION="Azure for Students"
LOCATION=polandcentral
RESOURCE_GROUP=rg-bloom
REPO=mihaialexmatei/bloom
APP_NAME=github-bloom-deploy

# Bicep may grant only these roles: AcrPull, Cognitive Services OpenAI User,
# Storage Blob Data Contributor.
GRANTABLE_ROLES="7f951dda-4ed3-4680-a7ca-43fe172d538d, 5e0bd9bd-7b93-4f28-af87-19fc36ad61bd, ba92f5b4-2d11-453d-a403-e96b0029c9fe"

az account set --subscription "$SUBSCRIPTION"
subscription_id=$(az account show --query id -o tsv)
tenant_id=$(az account show --query tenantId -o tsv)

az group create --name "$RESOURCE_GROUP" --location "$LOCATION" --tags project=bloom --output none
scope=$(az group show --name "$RESOURCE_GROUP" --query id -o tsv)

app_id=$(az ad app list --display-name "$APP_NAME" --query "[0].appId" -o tsv)
if [ -z "$app_id" ]; then
  app_id=$(az ad app create --display-name "$APP_NAME" --query appId -o tsv)
fi
sp_id=$(az ad sp list --filter "appId eq '$app_id'" --query "[0].id" -o tsv)
if [ -z "$sp_id" ]; then
  sp_id=$(az ad sp create --id "$app_id" --query id -o tsv)
fi

add_credential() {
  local name=$1 subject=$2
  if [ -z "$(az ad app federated-credential list --id "$app_id" --query "[?name=='$name'].name" -o tsv)" ]; then
    az ad app federated-credential create --id "$app_id" --output none --parameters "{
      \"name\": \"$name\",
      \"issuer\": \"https://token.actions.githubusercontent.com\",
      \"subject\": \"$subject\",
      \"audiences\": [\"api://AzureADTokenExchange\"]
    }"
  fi
}
add_credential main "repo:$REPO:ref:refs/heads/main"
add_credential azure-plan "repo:$REPO:environment:azure-plan"

grant() {
  local role=$1 condition=${2:-}
  if [ -z "$(az role assignment list --assignee "$sp_id" --role "$role" --scope "$scope" --query "[].id" -o tsv)" ]; then
    if [ -n "$condition" ]; then
      az role assignment create --assignee-object-id "$sp_id" --assignee-principal-type ServicePrincipal \
        --role "$role" --scope "$scope" --condition "$condition" --condition-version 2.0 --output none
    else
      az role assignment create --assignee-object-id "$sp_id" --assignee-principal-type ServicePrincipal \
        --role "$role" --scope "$scope" --output none
    fi
  fi
}
grant Contributor
grant "Role Based Access Control Administrator" "\
((!(ActionMatches{'Microsoft.Authorization/roleAssignments/write'})) \
OR (@Request[Microsoft.Authorization/roleAssignments:RoleDefinitionId] ForAnyOfAnyValues:GuidEquals {$GRANTABLE_ROLES})) \
AND ((!(ActionMatches{'Microsoft.Authorization/roleAssignments/delete'})) \
OR (@Resource[Microsoft.Authorization/roleAssignments:RoleDefinitionId] ForAnyOfAnyValues:GuidEquals {$GRANTABLE_ROLES}))"

gh variable set AZURE_CLIENT_ID --repo "$REPO" --body "$app_id"
gh variable set AZURE_TENANT_ID --repo "$REPO" --body "$tenant_id"
gh variable set AZURE_SUBSCRIPTION_ID --repo "$REPO" --body "$subscription_id"

owner_id=$(gh api "users/${REPO%%/*}" --jq .id)
gh api --method PUT "repos/$REPO/environments/azure-plan" --silent \
  --input - <<<"{\"reviewers\": [{\"type\": \"User\", \"id\": $owner_id}]}"

echo "Bootstrap done: $RESOURCE_GROUP in $LOCATION, deploy identity $APP_NAME."
