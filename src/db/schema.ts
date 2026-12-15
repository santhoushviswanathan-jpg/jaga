import { relations } from 'drizzle-orm';
import {
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  userId: serial('user_id').primaryKey(),
  uid: text('uid').unique(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  role: text('role').notNull().default('Staff'), // 'Admin' | 'Staff'
  status: text('status').notNull().default('Active'), // 'Active' | 'Inactive'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const suppliers = pgTable('suppliers', {
  supplierId: serial('supplier_id').primaryKey(),
  supplierName: text('supplier_name').notNull(),
  contactPerson: text('contact_person').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  address: text('address').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const medicines = pgTable('medicines', {
  medicineId: serial('medicine_id').primaryKey(),
  medicineCode: text('medicine_code').notNull().unique(),
  medicineName: text('medicine_name').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull().default(''),
  manufacturer: text('manufacturer').notNull(),
  minStockLevel: integer('min_stock_level').notNull().default(20),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const medicineBatches = pgTable(
  'medicine_batches',
  {
    batchId: serial('batch_id').primaryKey(),
    medicineId: integer('medicine_id')
      .references(() => medicines.medicineId, { onDelete: 'restrict' })
      .notNull(),
    supplierId: integer('supplier_id')
      .references(() => suppliers.supplierId, { onDelete: 'restrict' })
      .notNull(),
    batchNumber: text('batch_number').notNull(),
    quantity: integer('quantity').notNull().default(0),
    purchaseDate: text('purchase_date').notNull(), // YYYY-MM-DD
    expiryDate: text('expiry_date').notNull(), // YYYY-MM-DD
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('medicine_batch_unique_idx').on(
      table.medicineId,
      table.batchNumber,
    ),
  ],
);

export const stockTransactions = pgTable('stock_transactions', {
  transactionId: serial('transaction_id').primaryKey(),
  batchId: integer('batch_id')
    .references(() => medicineBatches.batchId, { onDelete: 'restrict' })
    .notNull(),
  transactionType: text('transaction_type').notNull(), // 'IN' | 'OUT' | 'ADJUST'
  quantity: integer('quantity').notNull(),
  transactionDate: timestamp('transaction_date').defaultNow().notNull(),
  userId: integer('user_id')
    .references(() => users.userId, { onDelete: 'restrict' })
    .notNull(),
  remarks: text('remarks').notNull().default(''),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  stockTransactions: many(stockTransactions),
}));

export const suppliersRelations = relations(suppliers, ({ many }) => ({
  batches: many(medicineBatches),
}));

export const medicinesRelations = relations(medicines, ({ many }) => ({
  batches: many(medicineBatches),
}));

export const medicineBatchesRelations = relations(
  medicineBatches,
  ({ one, many }) => ({
    medicine: one(medicines, {
      fields: [medicineBatches.medicineId],
      references: [medicines.medicineId],
    }),
    supplier: one(suppliers, {
      fields: [medicineBatches.supplierId],
      references: [suppliers.supplierId],
    }),
    transactions: many(stockTransactions),
  }),
);

export const stockTransactionsRelations = relations(
  stockTransactions,
  ({ one }) => ({
    batch: one(medicineBatches, {
      fields: [stockTransactions.batchId],
      references: [medicineBatches.batchId],
    }),
    user: one(users, {
      fields: [stockTransactions.userId],
      references: [users.userId],
    }),
  }),
);
