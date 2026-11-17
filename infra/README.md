# Infrastructure

Bicep for Bloom's single Azure environment, in resource group `rg-bloom` (Poland Central; the
Postgres server is in Norway East, see `postgresLocation`).

| File | Creates |
|---|---|
| `main.bicep` | The API's managed identity, a monthly budget, and the modules below |
| `modules/monitoring.bicep` | Log Analytics workspace (30 days, 1 GB/day cap) |
| `modules/registry.bicep` | Container Registry Basic, no admin user; AcrPull for the API identity |
| `modules/openai.bicep` | Azure OpenAI with key auth off, the model deployments (EU Data Zone); OpenAI User for the API identity and for the developer (the Postgres admin), so the coach can call the models from a laptop after `az login` |
| `modules/postgres.bicep` | PostgreSQL 17 Flexible Server B1ms, Entra sign-in only, pgvector allowed, database `bloom`, no firewall openings yet |
| `modules/environment.bicep` | Container Apps environment (consumption) that sends logs to the workspace |
| `main.bicepparam` | The values: Postgres region and admin, models, budget |

The Container App itself arrives with the release pipeline, which builds the image first. That
change also opens the Postgres firewall to the app's outbound addresses only.

## How changes are applied

Nothing is deployed from a laptop. A pull request that touches `infra/` runs `infra.yml`:

1. **build**: lint and compile, no Azure access.
2. **what-if**: lists what would change, in the job summary.

Merging to `main` runs **deploy** with the same template.

GitHub signs in to Azure with federated credentials (OIDC), so no Azure secret is stored in
GitHub. There are two identities, each usable from one place only:

| Identity | Signs in from | Can |
|---|---|---|
| `github-bloom-plan` | pull requests | read `rg-bloom` and run a what-if; change nothing |
| `github-bloom-deploy` | the `main` branch | change `rg-bloom` (Contributor), and grant only AcrPull, Cognitive Services OpenAI User and Storage Blob Data Contributor |

## First-time setup

The deploy identity cannot create itself. The subscription owner runs this once, with `az`
signed in to the Azure for Students subscription and `gh` signed in as the repository owner:

```sh
bash infra/bootstrap.sh
```

It is safe to re-run. It also registers the subscription for the resource types the template
uses (for example `Microsoft.DBforPostgreSQL`); without that the first deploy fails with
`MissingSubscriptionRegistration`, which the what-if does not catch.

## Check locally

```sh
az bicep lint --file infra/main.bicep
az bicep build-params --file infra/main.bicepparam --stdout > /dev/null
```

## Postgres region

This subscription cannot create a Postgres flexible server in Poland Central or Italy North: the
create fails with `SkuNotAvailable`, whatever the size or version, although the capabilities
listing says it is allowed. Switzerland North, UK South and Norway East accept `Standard_B1ms`
(tried on 16 Nov 2026). The server is in Norway East, inside the EEA.
