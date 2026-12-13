import {
  DBSQLParameter,
  DBSQLParameterType,
  executeSql,
  getDatabricksConfig,
  qualifyTable,
  quoteIdent,
  type SqlParamValue,
} from "./databricks";
import { cached } from "./server/cache";
import { GOLD_TABLES, type GoldColumnType, type GoldTableDef } from "./server/gold-tables";

export interface DateTimeFilter {
  gte?: Date;
  lte?: Date;
  gt?: Date;
  lt?: Date;
  equals?: Date;
}

export interface StringFilter {
  equals?: string | null;
  not?: string | null;
  in?: string[];
}

export type WhereInput = Record<string, unknown>;
export type OrderByInput = Record<string, "asc" | "desc"> | Array<Record<string, "asc" | "desc">>;

export interface FindManyArgs {
  where?: WhereInput;
  select?: Record<string, boolean>;
  orderBy?: OrderByInput;
  distinct?: string[];
  take?: number;
}

export interface FindUniqueArgs {
  where: WhereInput;
  select?: Record<string, boolean>;
}

export interface CountArgs {
  where?: WhereInput;
}

export interface AggregateArgs {
  where?: WhereInput;
  _min?: Record<string, boolean>;
  _max?: Record<string, boolean>;
  _sum?: Record<string, boolean>;
  _avg?: Record<string, boolean>;
  _count?: Record<string, boolean> | boolean;
}

export interface TableDelegate {
  findMany: (args?: FindManyArgs) => Promise<any[]>;
  findUnique: (args: FindUniqueArgs) => Promise<any | null>;
  count: (args?: CountArgs) => Promise<number>;
  aggregate: (args: AggregateArgs) => Promise<any>;
}

function coerceValue(raw: unknown, colType: GoldColumnType): unknown {
  switch (colType) {
    case "STRING":
      return raw === null || raw === undefined ? null : String(raw);
    case "BOOLEAN":
      if (raw === null || raw === undefined) return false;
      if (typeof raw === "boolean") return raw;
      if (typeof raw === "number") return raw !== 0;
      return String(raw).toLowerCase() === "true" || String(raw) === "1";
    case "INT":
    case "LONG":
    case "DOUBLE":
    case "DECIMAL": {
      if (raw === null || raw === undefined) return 0;
      const num = typeof raw === "bigint" ? Number(raw) : Number(raw);
      return Number.isFinite(num) ? num : 0;
    }
    case "DATE": {
      if (raw === null || raw === undefined) return null;
      if (raw instanceof Date) return raw;
      const str = String(raw).trim();
      if (!str) return null;
      if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
        return new Date(`${str}T00:00:00.000Z`);
      }
      const parsed = new Date(str);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    case "TIMESTAMP": {
      if (raw === null || raw === undefined) return null;
      if (raw instanceof Date) return raw;
      const str = String(raw).trim();
      if (!str) return null;
      const parsed = new Date(str);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    case "VARIANT":
    case "STRUCT":
    case "ARRAY":
      return raw === undefined ? null : raw;
  }
}

function toSqlParam(val: unknown, colType: GoldColumnType): SqlParamValue {
  if (val instanceof Date) {
    if (colType === "DATE") {
      return new DBSQLParameter({
        type: DBSQLParameterType.DATE,
        value: val.toISOString().slice(0, 10),
      });
    }
    return new DBSQLParameter({
      type: DBSQLParameterType.TIMESTAMP,
      value: val.toISOString(),
    });
  }
  if (typeof val === "string" && colType === "DATE") {
    return new DBSQLParameter({
      type: DBSQLParameterType.DATE,
      value: val.slice(0, 10),
    });
  }
  if (typeof val === "number" || typeof val === "boolean" || typeof val === "string") {
    return val;
  }
  return String(val);
}

interface CompiledTableMeta {
  tableName: string;
  def: GoldTableDef;
  camelToSnake: Record<string, string>;
  snakeToCamel: Record<string, string>;
  camelToType: Record<string, GoldColumnType>;
}

function buildWhereClause(
  where: WhereInput | undefined,
  meta: CompiledTableMeta,
  params: Record<string, SqlParamValue>,
  counter: { n: number }
): string {
  if (!where) return "";

  const nextParam = (val: unknown, colType: GoldColumnType): string => {
    const key = `p${counter.n++}`;
    params[key] = toSqlParam(val, colType);
    return `:${key}`;
  };

  const compileNode = (node: WhereInput): string => {
    const clauses: string[] = [];

    for (const [key, value] of Object.entries(node)) {
      if (value === undefined) continue;

      if (key === "OR" && Array.isArray(value)) {
        const sub = value.map((v) => compileNode(v as WhereInput)).filter(Boolean);
        clauses.push(sub.length ? `(${sub.join(" OR ")})` : "(1 = 0)");
        continue;
      }
      if (key === "AND" && Array.isArray(value)) {
        const sub = value.map((v) => compileNode(v as WhereInput)).filter(Boolean);
        if (sub.length) clauses.push(`(${sub.join(" AND ")})`);
        continue;
      }
      if (key === "NOT" && value && typeof value === "object") {
        const sub = compileNode(value as WhereInput);
        if (sub) clauses.push(`NOT (${sub})`);
        continue;
      }

      const snake = meta.camelToSnake[key];
      if (!snake) {
        throw new Error(`Unknown field "${key}" on gold table "${meta.tableName}"`);
      }
      const colType = meta.def.types[snake] ?? "STRING";
      const colSql = quoteIdent(snake);

      if (value === null) {
        clauses.push(`${colSql} IS NULL`);
        continue;
      }

      if (typeof value === "object" && !(value instanceof Date)) {
        const ops = value as Record<string, unknown>;
        if ("equals" in ops && ops.equals !== undefined) {
          if (ops.equals === null) clauses.push(`${colSql} IS NULL`);
          else clauses.push(`${colSql} = ${nextParam(ops.equals, colType)}`);
        }
        if ("not" in ops && ops.not !== undefined) {
          if (ops.not === null) clauses.push(`${colSql} IS NOT NULL`);
          else clauses.push(`${colSql} <> ${nextParam(ops.not, colType)}`);
        }
        if ("gte" in ops && ops.gte !== undefined) {
          clauses.push(`${colSql} >= ${nextParam(ops.gte, colType)}`);
        }
        if ("lte" in ops && ops.lte !== undefined) {
          clauses.push(`${colSql} <= ${nextParam(ops.lte, colType)}`);
        }
        if ("gt" in ops && ops.gt !== undefined) {
          clauses.push(`${colSql} > ${nextParam(ops.gt, colType)}`);
        }
        if ("lt" in ops && ops.lt !== undefined) {
          clauses.push(`${colSql} < ${nextParam(ops.lt, colType)}`);
        }
        if ("in" in ops && Array.isArray(ops.in)) {
          if (ops.in.length === 0) {
            clauses.push("(1 = 0)");
          } else {
            const placeholders = ops.in.map((item) => nextParam(item, colType));
            clauses.push(`${colSql} IN (${placeholders.join(", ")})`);
          }
        }
        continue;
      }

      clauses.push(`${colSql} = ${nextParam(value, colType)}`);
    }

    return clauses.length ? clauses.join(" AND ") : "";
  };

  const sql = compileNode(where);
  return sql ? ` WHERE ${sql}` : "";
}

function buildOrderByClause(orderBy: OrderByInput | undefined, meta: CompiledTableMeta): string {
  if (!orderBy) return "";
  const items = Array.isArray(orderBy) ? orderBy : [orderBy];
  const parts: string[] = [];

  for (const item of items) {
    for (const [camel, dir] of Object.entries(item)) {
      const snake = meta.camelToSnake[camel];
      if (!snake) {
        throw new Error(`Unknown orderBy field "${camel}" on gold table "${meta.tableName}"`);
      }
      parts.push(`${quoteIdent(snake)} ${dir === "desc" ? "DESC" : "ASC"}`);
    }
  }

  return parts.length ? ` ORDER BY ${parts.join(", ")}` : "";
}

function createDelegate(meta: CompiledTableMeta): TableDelegate {
  const { tableName, def, camelToSnake, camelToType } = meta;

  const selectedFields = (select?: Record<string, boolean>, distinct?: string[]): string[] => {
    if (select) {
      return Object.entries(select)
        .filter(([, enabled]) => Boolean(enabled))
        .map(([camel]) => camel);
    }
    if (distinct?.length) {
      return distinct;
    }
    return Object.values(def.fields);
  };

  const findMany = async (args: FindManyArgs = {}): Promise<any[]> => {
    const fields = selectedFields(args.select, args.distinct);
    const selectCols = fields.map((camel) => {
      const snake = camelToSnake[camel];
      if (!snake) throw new Error(`Unknown select field "${camel}" on "${tableName}"`);
      return `${quoteIdent(snake)} AS ${quoteIdent(camel)}`;
    });

    const distinctKw = args.distinct?.length ? "DISTINCT " : "";
    const params: Record<string, SqlParamValue> = {};
    const whereSql = buildWhereClause(args.where, meta, params, { n: 0 });
    const orderSql = buildOrderByClause(args.orderBy, meta);
    const limitSql =
      typeof args.take === "number" && Number.isFinite(args.take)
        ? ` LIMIT ${Math.max(0, Math.floor(args.take))}`
        : "";

    const sql = `SELECT ${distinctKw}${selectCols.join(", ")} FROM ${qualifyTable(tableName)}${whereSql}${orderSql}${limitSql}`;
    const rawRows = await executeSql<Record<string, unknown>>(sql, params);

    return rawRows.map((row) => {
      const out: Record<string, unknown> = {};
      for (const camel of fields) {
        out[camel] = coerceValue(row[camel], camelToType[camel] ?? "STRING");
      }
      return out;
    });
  };

  const findUnique = async (args: FindUniqueArgs): Promise<any | null> => {
    const rows = await findMany({ where: args.where, select: args.select, take: 1 });
    return rows[0] ?? null;
  };

  const count = async (args: CountArgs = {}): Promise<number> => {
    const params: Record<string, SqlParamValue> = {};
    const whereSql = buildWhereClause(args.where, meta, params, { n: 0 });
    const sql = `SELECT COUNT(*) AS cnt FROM ${qualifyTable(tableName)}${whereSql}`;
    const rows = await executeSql<{ cnt: number | bigint | string }>(sql, params);
    return Number(rows[0]?.cnt ?? 0);
  };

  const aggregate = async (args: AggregateArgs): Promise<any> => {
    const selectExprs: string[] = [];
    const specs: Array<{ op: "_min" | "_max" | "_sum" | "_avg"; camel: string; alias: string }> = [];

    const addSpecs = (op: "_min" | "_max" | "_sum" | "_avg", sqlFn: string, map?: Record<string, boolean>) => {
      if (!map) return;
      for (const [camel, enabled] of Object.entries(map)) {
        if (!enabled) continue;
        const snake = camelToSnake[camel];
        if (!snake) throw new Error(`Unknown aggregate field "${camel}" on "${tableName}"`);
        const alias = `${op}__${camel}`;
        selectExprs.push(`${sqlFn}(${quoteIdent(snake)}) AS ${quoteIdent(alias)}`);
        specs.push({ op, camel, alias });
      }
    };

    addSpecs("_min", "MIN", args._min);
    addSpecs("_max", "MAX", args._max);
    addSpecs("_sum", "SUM", args._sum);
    addSpecs("_avg", "AVG", args._avg);

    if (args._count === true) {
      selectExprs.push(`COUNT(*) AS ${quoteIdent("_count__all")}`);
    }

    if (selectExprs.length === 0) return {};

    const params: Record<string, SqlParamValue> = {};
    const whereSql = buildWhereClause(args.where, meta, params, { n: 0 });
    const sql = `SELECT ${selectExprs.join(", ")} FROM ${qualifyTable(tableName)}${whereSql}`;
    const rows = await executeSql<Record<string, unknown>>(sql, params);
    const row = rows[0] ?? {};

    const result: Record<string, any> = {};
    for (const s of specs) {
      result[s.op] ??= {};
      const raw = row[s.alias];
      if (raw === null || raw === undefined) {
        result[s.op][s.camel] = null;
      } else if (s.op === "_sum" || s.op === "_avg") {
        result[s.op][s.camel] = Number(raw);
      } else {
        result[s.op][s.camel] = coerceValue(raw, camelToType[s.camel] ?? "STRING");
      }
    }
    if (args._count === true) {
      result._count = Number(row._count__all ?? 0);
    }
    return result;
  };

  return { findMany, findUnique, count, aggregate };
}

export interface GoldDbClient {
  branch: TableDelegate;
  campaign: TableDelegate;
  customer: TableDelegate;
  customerSegment: TableDelegate;
  dateDim: TableDelegate;
  demoCustomer: TableDelegate;
  experimentVariantDim: TableDelegate;
  ecomProduct: TableDelegate;
  emailCampaign: TableDelegate;
  market: TableDelegate;
  paidAd: TableDelegate;
  paidSourceCampaign: TableDelegate;
  product: TableDelegate;
  programmaticCreative: TableDelegate;
  region: TableDelegate;
  socialCampaign: TableDelegate;
  vendorCampaign: TableDelegate;
  webExperimentVariant: TableDelegate;
  zipGeography: TableDelegate;
  bankingFundedAccountsMonthly: TableDelegate;
  brandSurveyWave: TableDelegate;
  campaignAttributionCoverage: TableDelegate;
  experimentVariantMart: TableDelegate;
  financeReconciliationMonthly: TableDelegate;
  paidMediaDaily: TableDelegate;
  paidReachWindow: TableDelegate;
  relationshipValueMonthly: TableDelegate;
  submissionFunnelMart: TableDelegate;
  directMailPerformanceMonthly: TableDelegate;
  ecomOrdersMonthly: TableDelegate;
  emailEngagementDaily: TableDelegate;
  newFundedCustomersMonthly: TableDelegate;
  offlineActivityMonthly: TableDelegate;
  salesTargetAttainmentMonthly: TableDelegate;
  vendorMediaDaily: TableDelegate;
  websiteEngagementDaily: TableDelegate;
  otelAnnotations: TableDelegate;
  otelLogs: TableDelegate;
  otelMetrics: TableDelegate;
  otelSpans: TableDelegate;
  fxRate: TableDelegate;
  salesTargetOverrideCandidate: TableDelegate;
  sourceAcceptanceCheck: TableDelegate;
}

function buildDbClient(): GoldDbClient {
  const client: Record<string, TableDelegate> = {};
  for (const [tableName, def] of Object.entries(GOLD_TABLES)) {
    const camelToSnake: Record<string, string> = {};
    const snakeToCamel: Record<string, string> = {};
    const camelToType: Record<string, GoldColumnType> = {};

    for (const [snake, camel] of Object.entries(def.fields)) {
      camelToSnake[camel] = snake;
      snakeToCamel[snake] = camel;
      camelToType[camel] = def.types[snake] ?? "STRING";
    }

    const delegateKey = def.model.charAt(0).toLowerCase() + def.model.slice(1);
    client[delegateKey] = createDelegate({
      tableName,
      def,
      camelToSnake,
      snakeToCamel,
      camelToType,
    });
  }
  return client as unknown as GoldDbClient;
}

export const db: GoldDbClient = buildDbClient();

/**
 * Fetch exact row counts across multiple Databricks gold tables in a single
 * UNION ALL query (falling back to per-table counts if any table is missing).
 */
export async function getTableRowCounts(
  tableNames: string[] = Object.keys(GOLD_TABLES).sort()
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (tableNames.length === 0) return counts;

  const cfg = getDatabricksConfig();
  const key = `row-counts:${cfg.catalog}.${cfg.schema}:${tableNames.join(",")}`;
  return cached(key, async () => {
    const result = new Map<string, number>();
    const CHUNK_SIZE = 40;
    const chunks: string[][] = [];
    for (let i = 0; i < tableNames.length; i += CHUNK_SIZE) {
      chunks.push(tableNames.slice(i, i + CHUNK_SIZE));
    }

    await Promise.all(
      chunks.map(async (chunk) => {
        const unionSql = chunk
          .map(
            (t) =>
              `SELECT '${t.replace(/'/g, "''")}' AS table_name, COUNT(*) AS row_count FROM ${qualifyTable(t, cfg)}`
          )
          .join("\nUNION ALL\n");

        try {
          const rows = await executeSql<{ table_name: string; row_count: number | bigint | string }>(unionSql);
          for (const r of rows) {
            result.set(String(r.table_name), Number(r.row_count ?? 0));
          }
        } catch {
          const settled = await Promise.allSettled(
            chunk.map(async (t) => {
              const rows = await executeSql<{ row_count: number | bigint | string }>(
                `SELECT COUNT(*) AS row_count FROM ${qualifyTable(t, cfg)}`
              );
              return [t, Number(rows[0]?.row_count ?? 0)] as const;
            })
          );
          for (const res of settled) {
            if (res.status === "fulfilled") {
              result.set(res.value[0], res.value[1]);
            }
          }
          if (settled.length > 0 && settled.every((r) => r.status === "rejected")) {
            const firstRejected = settled.find((r): r is PromiseRejectedResult => r.status === "rejected");
            if (firstRejected) throw firstRejected.reason;
          }
        }
      })
    );

    return result;
  });
}
