#!/usr/bin/env bash
# One-time setup that CI cannot do for itself: the resource group and the two identities
# GitHub Actions signs in with, their permissions, and the repository variables that name them.
# Run by the subscription owner, logged in to Azure (az) and GitHub (gh). Safe to re-run.
set -euo pipefail

SUBSCRIPTION="Azure for Students"
LOCATION=polandcentral
RESOURCE_GROUP=rg-bloom
REPO=mihaialexmatei/bloom
WHAT_IF_ROLE="Bloom What-If"

# The deploy identity may grant only these roles: AcrPull, Cognitive Services OpenAI User,
# Storage Blob Data Contributor.
GRANTABLE_ROLES="7f951dda-4ed3-4680-a7ca-43fe172d538d, 5e0bd9bd-7b93-4f28-af87-19fc36ad61bd, ba92f5b4-2d11-453d-a403-e96b0029c9fe"

az account set --subscription "$SUBSCRIPTION"
subscription_id=$(az account show --query id -o tsv)
tenant_id=$(az account show --query tenantId -o tsv)

# A subscription has to be registered for each kind of resource before the first one is created.
# The deploy identity only has rights inside the resource group, so it cannot do this itself,
# and a what-if does not notice a missing registration.
for namespace in Microsoft.ManagedIdentity Microsoft.OperationalInsights Microsoft.ContainerRegistry \
  Microsoft.CognitiveServices Microsoft.DBforPostgreSQL Microsoft.App Microsoft.Consumption; do
  az provider register --namespace "$namespace" --wait --output none
done

az group create --name "$RESOURCE_GROUP" --location "$LOCATION" --tags project=bloom --output none
scope=$(az group show --name "$RESOURCE_GROUP" --query id -o tsv)

# GitHub signs its tokens with a subject that carries the owner and repository ids, so a
# renamed or recreated repository cannot reuse this trust.
SUBJECT_PREFIX=$(gh api "repos/$REPO/actions/oidc/customization/sub" --jq .sub_claim_prefix)

# Prints the service principal id of an app that GitHub can sign in as from one subject.
github_identity() {
  local name=$1 subject=$2 app_id sp_id
  app_id=$(az ad app list --display-name "$name" --query "[0].appId" -o tsv)
  if [ -z "$app_id" ]; then
    app_id=$(az ad app create --display-name "$name" --query appId -o tsv)
  fi
  sp_id=$(az ad sp list --filter "appId eq '$app_id'" --query "[0].id" -o tsv)
  if [ -z "$sp_id" ]; then
    sp_id=$(az ad sp create --id "$app_id" --query id -o tsv)
  fi
  local credential="{
    \"name\": \"github\",
    \"issuer\": \"https://token.actions.githubusercontent.com\",
    \"subject\": \"$subject\",
    \"audiences\": [\"api://AzureADTokenExchange\"]
  }"
  local current
  current=$(az ad app federated-credential list --id "$app_id" --query "[?name=='github'].subject" -o tsv)
  if [ -z "$current" ]; then
    az ad app federated-credential create --id "$app_id" --output none --parameters "$credential"
  elif [ "$current" != "$subject" ]; then
    az ad app federated-credential update --id "$app_id" --federated-credential-id github \
      --output none --parameters "$credential"
  fi
  echo "$app_id $sp_id"
}

grant() {
  local principal=$1 role=$2 condition=${3:-}
  if [ -n "$(az role assignment list --assignee "$principal" --role "$role" --scope "$scope" --query "[].id" -o tsv)" ]; then
    return
  fi
  local args=(--assignee-object-id "$principal" --assignee-principal-type ServicePrincipal
    --role "$role" --scope "$scope" --output none)
  if [ -n "$condition" ]; then
    args+=(--condition "$condition" --condition-version 2.0)
  fi
  az role assignment create "${args[@]}"
}

if [ -z "$(az role definition list --name "$WHAT_IF_ROLE" --custom-role-only true --query "[].id" -o tsv)" ]; then
  az role definition create --output none --role-definition "{
    \"Name\": \"$WHAT_IF_ROLE\",
    \"Description\": \"Preview a deployment to $RESOURCE_GROUP without changing it.\",
    \"Actions\": [\"Microsoft.Resources/deployments/whatIf/action\"],
    \"AssignableScopes\": [\"$scope\"]
  }"
  until [ -n "$(az role definition list --name "$WHAT_IF_ROLE" --custom-role-only true --query "[].id" -o tsv)" ]; do
    sleep 5
  done
fi

plan=$(github_identity github-bloom-plan "$SUBJECT_PREFIX:pull_request")
read -r plan_app_id plan_sp_id <<<"$plan"
grant "$plan_sp_id" Reader
grant "$plan_sp_id" "$WHAT_IF_ROLE"

deploy=$(github_identity github-bloom-deploy "$SUBJECT_PREFIX:ref:refs/heads/main")
read -r deploy_app_id deploy_sp_id <<<"$deploy"
grant "$deploy_sp_id" Contributor
grant "$deploy_sp_id" "Role Based Access Control Administrator" "\
((!(ActionMatches{'Microsoft.Authorization/roleAssignments/write'})) \
OR (@Request[Microsoft.Authorization/roleAssignments:RoleDefinitionId] ForAnyOfAnyValues:GuidEquals {$GRANTABLE_ROLES})) \
AND ((!(ActionMatches{'Microsoft.Authorization/roleAssignments/delete'})) \
OR (@Resource[Microsoft.Authorization/roleAssignments:RoleDefinitionId] ForAnyOfAnyValues:GuidEquals {$GRANTABLE_ROLES}))"

gh variable set AZURE_TENANT_ID --repo "$REPO" --body "$tenant_id"
gh variable set AZURE_SUBSCRIPTION_ID --repo "$REPO" --body "$subscription_id"
gh variable set AZURE_PLAN_CLIENT_ID --repo "$REPO" --body "$plan_app_id"
gh variable set AZURE_DEPLOY_CLIENT_ID --repo "$REPO" --body "$deploy_app_id"

echo "Bootstrap done: $RESOURCE_GROUP in $LOCATION, identities github-bloom-plan and github-bloom-deploy."
