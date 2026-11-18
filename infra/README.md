# Infrastructure

Bicep for Bloom on Azure: shared resources and two apps (dev and prod), in resource group `rg-bloom` (Poland Central; the
Postgres server is in Norway East, see `postgresLocation`).

| File | Creates |
|---|---|
| `main.bicep` | The API's managed identity, a monthly budget, and the modules below |
| `modules/monitoring.bicep` | Log Analytics workspace (30 days, 1 GB/day cap) |
| `modules/registry.bicep` | Container Registry Basic, no admin user; AcrPull for the API identity |
| `modules/openai.bicep` | Azure OpenAI with key auth off, the model deployments (EU Data Zone); OpenAI User for the API identity and for the developer (the Postgres admin), so the coach can call the models from a laptop after `az login` |
| `modules/postgres.bicep` | PostgreSQL 17 Flexible Server B1ms, Entra sign-in only, pgvector allowed, databases `bloom` (prod) and `bloom_dev`; the API identity is an administrator; the firewall admits Azure-hosted callers |
| `modules/environment.bicep` | Container Apps environment (consumption) that sends logs to the workspace |
| `main.bicepparam` | The values: Postgres region and admin, models, budget |

| `app.bicep` | One app: the Container App (API + web app under `/app/`) and its manual ingest job |
| `app.dev.bicepparam`, `app.prod.bicepparam` | The two apps: `ca-bloom-dev` on `bloom_dev`, `ca-bloom` on `bloom` |

## Dev and prod

Both apps share everything in `main.bicep`: one environment, one registry, one Postgres server,
one Azure OpenAI account, one identity. They differ in their database and in when they change.

| | dev (`ca-bloom-dev`) | prod (`ca-bloom`) |
|---|---|---|
| Changes when | every merge to `main` that touches `api/` or `web/` | someone runs the `deploy` workflow from `main` and picks prod |
| Database | `bloom_dev` | `bloom` |

`deploy.yml` builds the image once per commit (tagged with the commit), deploys `app.bicep`, then
checks `/health`, `/ready`, `/version` and `/app/` on the public address. Both apps sleep when
idle (`minReplicas = 0`): free, but the first request after a pause takes several seconds. Set
`minReplicas = 1` in a parameter file to keep one awake.

The apps have **no sign-in configured**, so every protected route answers 401 and the web app
shows its preview content. `BLOOM_DEV_ROUTES` (the local sign-in) must never be set here: on a
public address it would hand a token to anyone.

The firewall rule lets any Azure-hosted caller reach the Postgres port, because Container Apps on
the consumption plan have no fixed outbound addresses. The server has no passwords; a caller
needs an Entra token for an identity that is a Postgres role.

## Knowledge base

Each database starts empty. The `ingest` workflow (run by hand from `main`, pick dev or prod)
starts that app's ingest job, which runs `python -m bloom.ingest` inside Azure. It calls the paid
embedding model: about one cent for all sources, nothing for unchanged ones.

## How changes are applied

Nothing is deployed from a laptop. A pull request that touches `infra/` runs `infra.yml`:

1. **build**: lint and compile, no Azure access.
2. **what-if**: lists what would change, in the job summary.

Merging to `main` runs **deploy** with the same template. The what-if job also previews both apps.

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
az bicep lint --file infra/app.bicep
IMAGE_TAG=lint az bicep build-params --file infra/app.dev.bicepparam --stdout > /dev/null
```

## Postgres region

This subscription cannot create a Postgres flexible server in Poland Central or Italy North: the
create fails with `SkuNotAvailable`, whatever the size or version, although the capabilities
listing says it is allowed. Switzerland North, UK South and Norway East accept `Standard_B1ms`
(tried on 16 Nov 2026). The server is in Norway East, inside the EEA.
