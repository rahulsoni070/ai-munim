// The everyday shop routes. Every one runs inside withShop(), with the shop from the login token.
import { Router } from 'express';
import { z } from 'zod';
import { paymentSchema, phoneSchema, productChangeSchema, productSchema, saleSchema } from '@ai-munim/shared';
import { withShop } from '../db.js';
import { requireOwner } from '../middleware/auth.js';
import * as customers from '../services/customerService.js';
import { getDashboard } from '../services/dashboardService.js';
import * as products from '../services/productService.js';
import * as sales from '../services/saleService.js';

export const shopRouter = Router();

const idOf = (req) => z.uuid('This link is not correct').parse(req.params.id);

// 🧾 Sales
shopRouter.get('/sales', async (req, res) => {
  res.json({ sales: await withShop(req.user.shopId, (db) => sales.listSales(db)) });
});
shopRouter.post('/sales', async (req, res) => {
  const sale = saleSchema.parse(req.body);
  const saved = await withShop(req.user.shopId, (db) => sales.createSale(db, req.user, sale));
  res.status(saved.alreadySaved ? 200 : 201).json({ sale: saved });
});
shopRouter.post('/sales/:id/cancel', requireOwner, async (req, res) => {
  await withShop(req.user.shopId, (db) => sales.cancelSale(db, req.user, idOf(req)));
  res.json({ ok: true });
});

// 📦 Items
shopRouter.get('/products', async (req, res) => {
  res.json({ products: await withShop(req.user.shopId, products.listProducts) });
});
shopRouter.post('/products', requireOwner, async (req, res) => {
  const product = productSchema.parse(req.body);
  res.status(201).json({ product: await withShop(req.user.shopId, (db) => products.addProduct(db, req.user.shopId, product)) });
});
shopRouter.patch('/products/:id', requireOwner, async (req, res) => {
  const change = productChangeSchema.parse(req.body);
  res.json({ product: await withShop(req.user.shopId, (db) => products.changeProduct(db, idOf(req), change)) });
});

// 📒 Udhaar
shopRouter.get('/udhaar', async (req, res) => {
  res.json({ customers: await withShop(req.user.shopId, (db) => customers.listUdhaar(db)) });
});
shopRouter.get('/customers/:id', async (req, res) => {
  res.json({ customer: await withShop(req.user.shopId, (db) => customers.getRegister(db, idOf(req))) });
});
shopRouter.post('/customers/:id/payments', async (req, res) => {
  const { amountPaise } = paymentSchema.parse(req.body);
  res.status(201).json(await withShop(req.user.shopId, (db) => customers.recordPayment(db, req.user, idOf(req), amountPaise)));
});
shopRouter.patch('/customers/:id', async (req, res) => {
  const { phone } = phoneSchema.parse(req.body);
  await withShop(req.user.shopId, (db) => customers.setPhone(db, idOf(req), phone));
  res.json({ ok: true });
});

// 📊 Dashboard
shopRouter.get('/dashboard', requireOwner, async (req, res) => {
  res.json(await withShop(req.user.shopId, getDashboard));
});
