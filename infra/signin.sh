#!/usr/bin/env bash
# Howest sign-in for Bloom: one app registration in the Howest tenant, sign-in only (openid,
# profile, email), used by the web app with the authorization code flow and PKCE. No secret and
# no API permissions. Prints the three settings the API needs.
# Run by Alex, logged in to Azure (az). Safe to re-run: the sign-in addresses are replaced by
# the list below plus any passed as arguments (for example a phone test through Tailscale).
set -euo pipefail

SUBSCRIPTION="Azure for Students"
APP_NAME="Bloom sign-in"
REDIRECTS=(
  https://ca-bloom.greenriver-5e52dcae.polandcentral.azurecontainerapps.io/app/
  http://localhost:8000/app/
  "$@"
)

az account set --subscription "$SUBSCRIPTION"
tenant_id=$(az account show --query tenantId -o tsv)

app_id=$(az ad app list --display-name "$APP_NAME" --query "[0].appId" -o tsv)
if [ -z "$app_id" ]; then
  app_id=$(az ad app create --display-name "$APP_NAME" --sign-in-audience AzureADMyOrg \
    --query appId -o tsv)
fi
if [ -z "$(az ad sp list --filter "appId eq '$app_id'" --query "[0].id" -o tsv)" ]; then
  az ad sp create --id "$app_id" --output none
fi

uris=$(printf '"%s",' "${REDIRECTS[@]}")
az rest --method PATCH --url "https://graph.microsoft.com/v1.0/applications(appId='$app_id')" \
  --headers content-type=application/json --body "{
    \"spa\": {\"redirectUris\": [${uris%,}]},
    \"web\": {\"redirectUris\": [], \"implicitGrantSettings\": {\"enableIdTokenIssuance\": false}}
  }"

echo "BLOOM_AUTH_ISSUER=https://login.microsoftonline.com/$tenant_id/v2.0"
echo "BLOOM_AUTH_AUDIENCE=$app_id"
echo "BLOOM_AUTH_JWKS_URL=https://login.microsoftonline.com/$tenant_id/discovery/v2.0/keys"
