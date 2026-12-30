// Checks SQL written by the AI BEFORE it runs.
//
// We don't search the text for bad words, because "DELETE" can hide in many ways.
// We parse the SQL with Postgres's own parser into a tree, and allow only what is on our lists.
// Everything else is refused.
import { parse } from 'libpg-query';

const VIEWS = new Set(['sales', 'sale_items', 'udhaar', 'payments', 'items']);

const FUNCTIONS = new Set([
  'sum', 'count', 'avg', 'min', 'max', 'round', 'abs', 'ceil', 'floor', 'coalesce', 'nullif', 'greatest', 'least',
  'lower', 'upper', 'trim', 'btrim', 'length', 'concat', 'string_agg', 'to_char',
  'date_trunc', 'date_part', 'extract', 'make_interval', 'age', 'now', 'generate_series',
  'row_number', 'rank', 'dense_rank', 'lag', 'lead', 'first_value', 'last_value',
]);

export class SqlRefused extends Error {}

export const MAX_ROWS = 100;

export async function guardSql(sql) {
  let tree;
  try {
    tree = await parse(sql);
  } catch (error) {
    throw new SqlRefused(`This is not correct SQL: ${error.message}`);
  }
  if (tree.stmts?.length !== 1) throw new SqlRefused('Write exactly one SELECT.');
  if (!tree.stmts[0].stmt.SelectStmt) throw new SqlRefused('Only SELECT is allowed.');

  // Names made inside the query itself: WITH best AS (...)
  const ownNames = new Set();
  walk(tree, (type, node) => {
    if (type === 'CommonTableExpr') ownNames.add(node.ctename);
  });

  walk(tree, (type, node) => {
    if (type.endsWith('Stmt') && type !== 'SelectStmt') throw new SqlRefused('Only SELECT is allowed.');
    if (type === 'intoClause' || type === 'lockingClause') throw new SqlRefused('Only reading is allowed.');
    if (type === 'ParamRef') throw new SqlRefused('Write the values directly, not $1.');

    if (type === 'RangeVar') {
      const ours = node.schemaname === 'ask' || node.schemaname === undefined;
      const known = VIEWS.has(node.relname) || (node.schemaname === undefined && ownNames.has(node.relname));
      if (!ours || !known || node.catalogname) {
        throw new SqlRefused(`"${node.relname}" can't be used. Use only: ${[...VIEWS].join(', ')}.`);
      }
    }
    if (type === 'FuncCall') {
      const parts = node.funcname.map((part) => part.String.sval);
      const name = parts.at(-1);
      const plain = parts.length === 1 || (parts.length === 2 && parts[0] === 'pg_catalog');
      if (!plain || !FUNCTIONS.has(name)) throw new SqlRefused(`The function ${name} is not allowed.`);
    }
  });

  // Whatever the AI wrote, never read more than 100 rows.
  return `SELECT * FROM (${sql.trim().replace(/;\s*$/, '')}\n) AS answer LIMIT ${MAX_ROWS}`;
}

// Visit every node of the tree. In this tree a node looks like { RangeVar: { relname: "sales" } }.
function walk(value, visit) {
  if (Array.isArray(value)) return value.forEach((v) => walk(v, visit));
  if (value === null || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (child && typeof child === 'object' && !Array.isArray(child)) visit(key, child);
    else if (key === 'lockingClause') visit(key, child);
    walk(child, visit);
  }
}
