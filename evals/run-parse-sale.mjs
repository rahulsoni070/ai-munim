// How often is a typed sale read correctly?   Run:  npm run eval:sales
//
// One line counts as correct only if EVERY part is right: items, quantity, rupees, customer, payment.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// The app's settings need these two, but this script never opens the database.
process.env.DATABASE_URL ||= 'postgresql://not-used/eval';
process.env.JWT_SECRET ||= 'not-used-in-evals-not-used-in-evals';

const { fastEngineName: engineName, hasModel } = await import('../apps/api/src/ai/llm.js');
const { readSaleText, toDraft } = await import('../apps/api/src/ai/parseSale.js');
const { toHinglish } = await import('../packages/shared/src/index.js');
const { normalise } = await import('../apps/api/src/lib/text.js');

const here = new URL('./', import.meta.url);
const set = JSON.parse(readFileSync(new URL('parse-sale-30.json', here)));
const customers = set.customers.map((name) => ({ name }));

// A comparable picture of a bill. The order of items does not matter.
const shape = (items, customer, payment) =>
  JSON.stringify({
    items: items.map((i) => [normalise(i.name), i.qty, i.rupees]).sort(),
    customer: customer ? normalise(customer) : null,
    payment,
  });

const results = [];
for (const line of set.lines) {
  const text = toHinglish(line.text); // the API does this too
  const started = Date.now();
  let got;
  try {
    const { data: parsed } = await readSaleText({}, text, set.products);
    const draft = toDraft(parsed, { text, products: set.products, customers });
    const items = draft.items.map((i) => ({ ...i, rupees: i.amountPaise === null ? null : i.amountPaise / 100 }));
    got = shape(items, draft.customerName, draft.paymentMode);
  } catch (error) {
    got = `error: ${error.message}`;
  }
  const want = shape(line.items, line.customer, line.payment);
  results.push({ text: line.text, pass: got === want, ms: Date.now() - started, ...(got !== want && { want, got }) });
  console.log(got === want ? '  ok  ' : ' MISS ', line.text);
  if (hasModel) await new Promise((r) => setTimeout(r, 4000)); // free keys allow only a few calls a minute
}

const passed = results.filter((r) => r.pass).length;
const report = {
  engine: engineName,
  usesModel: hasModel,
  date: new Date().toISOString(),
  passed,
  total: results.length,
  percent: Math.round((passed / results.length) * 100),
  results,
};
mkdirSync(new URL('results/', here), { recursive: true });
const file = `results/parse-sale-${engineName.replace(/[^a-z0-9.]+/gi, '-').replace(/-$/, '')}.json`;
writeFileSync(new URL(file, here), JSON.stringify(report, null, 1) + '\n');
console.log(`\n${passed} of ${results.length} lines correct (${report.percent}%)  engine: ${engineName}\nSaved evals/${file}`);
