// The 6 things the assistant can do.
//
//   READ tools   run at once. They change nothing.
//   WRITE tools  never run from here. They only PREPARE a clear sentence for the Approve card.
//                actionService.js runs them, after a person taps Approve.
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { formatRupees, reminderLink } from '@ai-munim/shared';
import { pool, withShop } from '../db.js';
import { HttpError } from '../lib/httpError.js';
import { findByName, numbersIn } from '../lib/text.js';
import { listUdhaar } from '../services/customerService.js';
import { listProducts } from '../services/productService.js';
import { askShop } from './askShop.js';
import { answerGst } from './gstAnswer.js';
import { toDraft } from './parseSale.js';

const name = z.string().trim().min(1).max(80);
const rupees = z.number().positive().max(1_000_000);

// A problem the user can fix, like "Who is Ramesh?". It is shown as a normal chat answer.
export class NeedsInfo extends Error {}

export const TOOLS = {
  ask_shop: {
    kind: 'read',
    help: 'Answer a question from the shop\'s own data: sales, best sellers, who owes money, stock, prices. args: {"question": string}',
    args: z.object({ question: z.string().trim().min(1).max(300) }),
    run: (user, args) => askShop(user, args.question),
  },
  gst_lookup: {
    kind: 'read',
    help: 'Find the official GST rate of some goods. args: {"question": string}',
    args: z.object({ question: z.string().trim().min(1).max(300) }),
    run: (user, args) => answerGst(user, args.question),
  },
  make_reminders: {
    kind: 'read', // it only makes links. The shopkeeper presses Send in WhatsApp himself.
    help: 'Make polite WhatsApp udhaar reminders, for one customer or for everyone above an amount. args: {"customer": string|null, "min_rupees": number|null}',
    args: z.object({ customer: name.nullable().default(null), min_rupees: rupees.nullable().default(null) }),
    run: makeReminders,
  },
  record_sale: {
    kind: 'write',
    help: 'Make and save a bill. amount_rupees is for the whole line, null if the user wrote no price. args: {"items": [{"name": string, "qty": number, "amount_rupees": number|null}], "customer": string|null, "payment": "cash"|"upi"|"udhaar"}',
    args: z.object({
      items: z.array(z.object({ name, qty: z.number().positive().max(100_000), amount_rupees: z.number().min(0).max(1_000_000).nullable().default(null) })).min(1).max(50),
      customer: name.nullable().default(null),
      payment: z.enum(['cash', 'upi', 'udhaar']).default('cash'),
    }),
    prepare: prepareSale,
  },
  record_payment: {
    kind: 'write',
    help: 'A customer paid back udhaar. paid_all is true only if the user says they cleared everything. args: {"customer": string, "amount_rupees": number|null, "paid_all": boolean}',
    args: z.object({ customer: name, amount_rupees: rupees.nullable().default(null), paid_all: z.boolean().default(false) }),
    prepare: preparePayment,
  },
  add_stock: {
    kind: 'write',
    help: 'New stock arrived. args: {"item": string, "qty": number}',
    args: z.object({ item: name, qty: z.number().positive().max(100_000) }),
    prepare: prepareStock,
  },
};

async function makeReminders(user, { customer, min_rupees }) {
  const minPaise = min_rupees ? Math.round(min_rupees * 100) : 1;
  const owing = await withShop(user.shopId, (db) => listUdhaar(db, { minPaise }));
  let people = owing;
  if (customer) {
    const one = findByName(customer, owing);
    if (!one) return { type: 'text', text: `${customer} does not owe anything right now.` };
    people = [one];
  }
  if (!people.length) return { type: 'text', text: 'Nobody owes that much right now.' };

  const shopName = await getShopName(user);
  return {
    type: 'reminders',
    text: people.length === 1 ? `Reminder for ${people[0].name}` : `${people.length} reminders`,
    people: people.map((p) => ({
      id: p.id,
      name: p.name,
      balancePaise: p.balancePaise,
      link: reminderLink({ phone: p.phone, customer: p.name, shopName, balancePaise: p.balancePaise }),
    })),
  };
}

async function getShopName(user) {
  const { rows } = await pool.query('SELECT name FROM shops WHERE id = $1', [user.shopId]);
  return rows[0]?.name ?? 'our shop';
}

// ---- Preparing writes. `said` = everything the user typed, to catch numbers the AI made up. ----

const PAID_BY = { cash: 'paid in cash', upi: 'paid by UPI', udhaar: 'on udhaar' };

async function prepareSale(user, args, said) {
  const { products, customers } = await withShop(user.shopId, async (db) => ({
    products: await listProducts(db),
    customers: (await db.query('SELECT name FROM customers')).rows,
  }));
  const parsed = {
    items: args.items.map((i) => ({ name: i.name, qty: i.qty, amount: i.amount_rupees })),
    customer: args.customer,
    payment: args.payment,
  };
  const draft = toDraft(parsed, { text: said, products, customers });

  const noPrice = draft.items.find((i) => i.amountPaise === null);
  if (noPrice) throw new NeedsInfo(`What is the price of ${noPrice.name}? It is not in your list yet.`);
  if (draft.paymentMode === 'udhaar' && !draft.customerName) throw new NeedsInfo('Whose udhaar is this? Tell me the name.');

  const total = draft.items.reduce((sum, i) => sum + i.amountPaise, 0);
  const lines = draft.items.map((i) => `${i.qty} ${i.name} ${formatRupees(i.amountPaise)}`).join(', ');
  const who = draft.customerName ? ` for ${draft.customerName}${draft.isNewCustomer ? ' (new customer)' : ''}` : '';
  return {
    // `show` is the same thing in parts, so the website can draw a nice card
    show: {
      title: `New bill${who}, ${PAID_BY[draft.paymentMode]}`,
      rows: draft.items.map((i) => ({ name: `${i.qty} ${i.name}`, value: formatRupees(i.amountPaise) })),
      total: formatRupees(total),
    },
    summary: `Save a bill of ${formatRupees(total)}${who}, ${PAID_BY[draft.paymentMode]}: ${lines}`,
    args: {
      requestId: randomUUID(),
      paymentMode: draft.paymentMode,
      customerName: draft.customerName,
      rawText: said.slice(-500),
      items: draft.items.map(({ name: itemName, qty, amountPaise }) => ({ name: itemName, qty, amountPaise })),
    },
  };
}

async function preparePayment(user, args, said) {
  const owing = await withShop(user.shopId, (db) => listUdhaar(db));
  const customer = findByName(args.customer, owing);
  if (!customer) throw new NeedsInfo(`I can't find ${args.customer} in your udhaar list. Check the spelling on the Udhaar page.`);

  const amountWasTyped = args.amount_rupees !== null && numbersIn(said).includes(args.amount_rupees);
  if (!amountWasTyped && !args.paid_all) throw new NeedsInfo(`How much did ${customer.name} pay?`);
  const amountPaise = amountWasTyped ? Math.round(args.amount_rupees * 100) : customer.balancePaise;
  if (amountPaise > customer.balancePaise) {
    throw new NeedsInfo(`${customer.name} owes only ${formatRupees(customer.balancePaise)}. Please check the amount.`);
  }
  return {
    show: {
      title: `${customer.name} paid ${formatRupees(amountPaise)}`,
      label: `${customer.name}'s udhaar`,
      from: formatRupees(customer.balancePaise),
      to: formatRupees(customer.balancePaise - amountPaise),
    },
    summary: `${customer.name} paid ${formatRupees(amountPaise)}. Udhaar goes from ${formatRupees(customer.balancePaise)} to ${formatRupees(customer.balancePaise - amountPaise)}`,
    args: { customerId: customer.id, amountPaise },
  };
}

async function prepareStock(user, args, said) {
  const products = await withShop(user.shopId, listProducts);
  const product = findByName(args.item, products);
  if (!product) throw new NeedsInfo(`${args.item} is not in your items yet. Add it on the Items page first.`);
  if (!numbersIn(said).includes(args.qty)) throw new NeedsInfo(`How many ${product.name} arrived?`);
  const before = product.stockQty ?? 0;
  const total = Math.round((before + args.qty) * 1000) / 1000;
  return {
    show: { title: `${args.qty} ${product.name} arrived`, label: `${product.name} in stock`, from: String(before), to: String(total) },
    summary: `Add ${args.qty} ${product.name} to stock (${before} → ${total})`,
    args: { productId: product.id, qty: args.qty },
  };
}

export function checkToolArgs(tool, args) {
  if (!TOOLS[tool]) throw new HttpError(400, 'unknown_tool', `There is no tool called ${tool}.`);
  return TOOLS[tool].args.parse(args);
}
