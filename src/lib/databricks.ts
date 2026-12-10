import { DBSQLClient, DBSQLParameter, DBSQLParameterType } from "@databricks/sql";
import type IDBSQLClient from "@databricks/sql/dist/contracts/IDBSQLClient";
import type IDBSQLSession from "@databricks/sql/dist/contracts/IDBSQLSession";
import type { DBSQLParameterValue } from "@databricks/sql/dist/DBSQLParameter";

export type SqlParamValue = DBSQLParameter | DBSQLParameterValue;

export interface DatabricksConfig {
  host: string;
  httpPath: string;
  catalog: string;
  schema: string;
  token?: string;
  clientId?: string;
  clientSecret?: string;
}

export function getDatabricksConfig(): DatabricksConfig {
  const rawHost = (process.env.DATABRICKS_HOST ?? process.env.DATABRICKS_SERVER_HOSTNAME ?? "").trim();
  const host = rawHost.replace(/^https?:\/\//i, "").replace(/\/+$/, "");

  const warehouseId = (process.env.DATABRICKS_WAREHOUSE_ID ?? "").trim();
  const explicitPath = (process.env.DATABRICKS_HTTP_PATH ?? "").trim();
  const httpPath = explicitPath || (warehouseId ? `/sql/1.0/warehouses/${warehouseId}` : "");

  const catalog = (process.env.DATABRICKS_CATALOG ?? "media-poc").trim() || "media-poc";
  const schema = (process.env.DATABRICKS_SCHEMA ?? "gold_business").trim() || "gold_business";

  const token = (process.env.DATABRICKS_TOKEN ?? "").trim() || undefined;
  const clientId = (process.env.DATABRICKS_CLIENT_ID ?? "").trim() || undefined;
  const clientSecret = (process.env.DATABRICKS_CLIENT_SECRET ?? "").trim() || undefined;

  return { host, httpPath, catalog, schema, token, clientId, clientSecret };
}

/** Backtick-quote a Unity Catalog identifier (handles hyphens like `media-poc`). */
export function quoteIdent(identifier: string): string {
  return "`" + identifier.replace(/`/g, "``") + "`";
}

/** Fully qualified 3-level Unity Catalog table name. */
export function qualifyTable(tableName: string, cfg = getDatabricksConfig()): string {
  return `${quoteIdent(cfg.catalog)}.${quoteIdent(cfg.schema)}.${quoteIdent(tableName)}`;
}

interface DatabricksState {
  client?: IDBSQLClient;
  session?: IDBSQLSession;
  connecting?: Promise<{ client: IDBSQLClient; session: IDBSQLSession }>;
  configKey?: string;
}

const globalForDatabricks = globalThis as unknown as {
  __databricksState?: DatabricksState;
};

const state: DatabricksState =
  globalForDatabricks.__databricksState ?? (globalForDatabricks.__databricksState = {});

function configSignature(cfg: DatabricksConfig): string {
  return [cfg.host, cfg.httpPath, cfg.catalog, cfg.schema, cfg.clientId ?? "", cfg.token ? "tok" : "oauth"].join("|");
}

async function openFreshConnection(cfg: DatabricksConfig): Promise<{ client: IDBSQLClient; session: IDBSQLSession }> {
  if (!cfg.host) {
    throw new Error(
      "Missing DATABRICKS_HOST (or DATABRICKS_SERVER_HOSTNAME). Configure Databricks workspace host."
    );
  }
  if (!cfg.httpPath) {
    throw new Error(
      "Missing DATABRICKS_WAREHOUSE_ID or DATABRICKS_HTTP_PATH. Attach a sql-warehouse resource in app.yaml or set DATABRICKS_HTTP_PATH."
    );
  }

  const client = new DBSQLClient();
  client.on("error", (err) => {
    console.error("[databricks-sql] client error:", err);
  });

  const authOptions = cfg.token
    ? { authType: "access-token" as const, token: cfg.token }
    : cfg.clientId && cfg.clientSecret
      ? {
          authType: "databricks-oauth" as const,
          oauthClientId: cfg.clientId,
          oauthClientSecret: cfg.clientSecret,
        }
      : { authType: "databricks-oauth" as const };

  await client.connect({
    host: cfg.host,
    path: cfg.httpPath,
    retryMaxAttempts: 3,
    ...authOptions,
  });

  const session = await client.openSession({
    initialCatalog: cfg.catalog,
    initialSchema: cfg.schema,
  });

  return { client, session };
}

async function getSession(): Promise<{ client: IDBSQLClient; session: IDBSQLSession }> {
  const cfg = getDatabricksConfig();
  const sig = configSignature(cfg);

  if (state.client && state.session && state.configKey === sig) {
    return { client: state.client, session: state.session };
  }

  if (state.connecting && state.configKey === sig) {
    return state.connecting;
  }

  // Close stale connection if config changed
  await resetConnection();

  state.configKey = sig;
  state.connecting = openFreshConnection(cfg)
    .then((conn) => {
      state.client = conn.client;
      state.session = conn.session;
      state.connecting = undefined;
      return conn;
    })
    .catch((err) => {
      state.connecting = undefined;
      state.client = undefined;
      state.session = undefined;
      throw err;
    });

  return state.connecting;
}

export async function resetConnection(failedSession?: IDBSQLSession): Promise<void> {
  if (failedSession && state.session && state.session !== failedSession) {
    return; // Another caller already rotated the session
  }
  const prevSession = state.session;
  const prevClient = state.client;
  state.session = undefined;
  state.client = undefined;
  state.connecting = undefined;

  if (prevSession) {
    await prevSession.close().catch(() => {});
  }
  if (prevClient) {
    await prevClient.close().catch(() => {});
  }
}

function isRetryableSessionError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes("invalid sessionhandle") ||
    msg.includes("session is closed") ||
    msg.includes("session not found") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("socket hang up") ||
    msg.includes("unauthorized") ||
    msg.includes("token expired")
  );
}

/**
 * Execute a SQL statement against the configured Databricks SQL Warehouse
 * and return all fetched rows. Retries once if the cached session rotated or expired.
 */
export async function executeSql<T = Record<string, unknown>>(
  sql: string,
  namedParameters?: Record<string, SqlParamValue>
): Promise<T[]> {
  let attempt = 0;
  while (true) {
    const { session } = await getSession();
    try {
      const operation = await session.executeStatement(sql, {
        namedParameters,
        runAsync: false,
      });
      try {
        const rows = await operation.fetchAll();
        return rows as T[];
      } finally {
        await operation.close().catch(() => {});
      }
    } catch (err) {
      if (attempt === 0 && isRetryableSessionError(err)) {
        attempt++;
        await resetConnection(session);
        continue;
      }
      throw err;
    }
  }
}

export { DBSQLParameter, DBSQLParameterType };
