# Meridian IQ — Databricks Gold Layer Analytics

Enterprise marketing analytics application connected directly to Databricks Unity Catalog (`gold_business` / `gold` schema) via Databricks SQL (`@databricks/sql`).

## Architecture

- **Frontend**: Next.js 16 (App Router), React 19, Tailwind CSS, shadcn/ui, Recharts, TanStack Query
- **Backend**: Next.js API Routes (`/api/*`) querying Databricks SQL Warehouses using `@databricks/sql`
- **Platform coverage**: Paid-media delivery KPIs use `mart_vendor_media_daily` as the system of record across all ten platforms (Google Ads, YouTube, Meta, TikTok, Programmatic, X, LinkedIn, Reddit, Pinterest, Snapchat). `mart_demo_paid_media_daily` is used only for modeled comparison and creative-format detail, so overlapping platforms are never double counted.
- **Testing**: `npm test` runs the platform-metrics regression suite with `tsx --test`.
- **Authentication**:
  - **Databricks Apps**: Automatic OAuth M2M via injected `DATABRICKS_HOST`, `DATABRICKS_CLIENT_ID`, and `DATABRICKS_CLIENT_SECRET`, plus `DATABRICKS_WAREHOUSE_ID` bound in `app.yaml`
  - **Local Development**: PAT (`DATABRICKS_TOKEN`) or Service Principal OAuth M2M (`DATABRICKS_CLIENT_ID` + `DATABRICKS_CLIENT_SECRET`)

## Environment Variables

| Variable | Description | Default |
|---|---|---|
| `DATABRICKS_HOST` | Databricks workspace hostname (auto-injected in Databricks Apps) | — |
| `DATABRICKS_WAREHOUSE_ID` | SQL Warehouse ID (bound via `valueFrom: sql-warehouse` in `app.yaml`) | — |
| `DATABRICKS_HTTP_PATH` | Optional explicit SQL Warehouse HTTP path override | `/sql/1.0/warehouses/$DATABRICKS_WAREHOUSE_ID` |
| `DATABRICKS_TOKEN` | Personal Access Token (local dev only) | — |
| `DATABRICKS_CLIENT_ID` | Service Principal client ID (auto-injected in Databricks Apps) | — |
| `DATABRICKS_CLIENT_SECRET` | Service Principal client secret (auto-injected in Databricks Apps) | — |
| `DATABRICKS_CATALOG` | Unity Catalog name containing the gold schema | `media-poc` |
| `DATABRICKS_SCHEMA` | Schema name (`gold_business` or `gold`) | `gold_business` |

## Deploying on Databricks Apps

1. **Create the App** in your Databricks workspace (**Compute > Apps > Create app**).
2. **Attach a SQL Warehouse Resource**:
   - Under **Settings > Resources**, click **+ Add resource** -> **SQL warehouse**.
   - Set the **Resource key** to `sql-warehouse` (matches `app.yaml`) with **Can use** permission.
3. **Grant Unity Catalog Permissions** to the App's Service Principal:
   ```sql
   GRANT USE CATALOG ON CATALOG `media-poc` TO `<app-service-principal>`;
   GRANT USE SCHEMA ON SCHEMA `media-poc`.`gold_business` TO `<app-service-principal>`;
   GRANT SELECT ON SCHEMA `media-poc`.`gold_business` TO `<app-service-principal>`;
   ```
   *(If your workspace uses the `gold` schema instead of `gold_business`, update `DATABRICKS_SCHEMA` in `app.yaml` to `gold` and grant on `gold`.)*
4. **Deploy**:
   ```bash
   databricks sync . /Workspace/Users/<you>/meridian-iq-analytics
   databricks apps deploy meridian-iq-analytics --source-code-path /Workspace/Users/<you>/meridian-iq-analytics
   ```
   Databricks Apps will automatically run `npm install`, `npm run build`, and `npm run start` (listening on `DATABRICKS_APP_PORT`).

## Local Development

```bash
cp .env.example .env.local
# Fill in DATABRICKS_HOST, DATABRICKS_WAREHOUSE_ID, and DATABRICKS_TOKEN (or OAuth M2M creds)
npm install
npm run dev
```
