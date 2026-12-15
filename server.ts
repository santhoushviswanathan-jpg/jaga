import 'dotenv/config';
import express, { type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  ApiError,
  createBatch,
  createMedicine,
  createOrInviteUser,
  createSupplier,
  deleteBatch,
  deleteMedicine,
  deleteSupplier,
  generateReport,
  getDashboardData,
  getNearExpiryWarningDays,
  listBatches,
  listMedicines,
  listStockTransactions,
  listSuppliers,
  listUsers,
  recordStockTransaction,
  searchInventory,
  seedInitialPharmacyDataIfEmpty,
  setNearExpiryWarningDays,
  updateBatch,
  updateMedicine,
  updateSupplier,
  updateUserAccount,
} from './src/db/queries.ts';
import type { ExpiryStatus, ReportType, StockStatus, TransactionType } from './src/types/meditrack.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

function handleRouteError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof ApiError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error(fallbackMessage, error);
  const message = error instanceof Error ? error.message : fallbackMessage;
  res.status(500).json({ error: message });
}

function parsePositiveInt(val: unknown): number | null {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Module 01: Session profile & automatic first-time starter inventory seed
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await seedInitialPharmacyDataIfEmpty(req.dbUser!.userId);
    res.json({
      user: {
        userId: req.dbUser!.userId,
        uid: req.dbUser!.uid,
        fullName: req.dbUser!.fullName,
        email: req.dbUser!.email,
        role: req.dbUser!.role,
        status: req.dbUser!.status,
        createdAt: req.dbUser!.createdAt.toISOString(),
      },
    });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load user profile.');
  }
});

// Module 01: Admin Staff & Account Management
app.get('/api/users', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const rows = await listUsers();
    res.json({ users: rows });
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch staff accounts.');
  }
});

app.post('/api/users', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const fullName = String(req.body?.fullName ?? '').trim();
    const email = String(req.body?.email ?? '').trim();
    const role = req.body?.role === 'Admin' ? 'Admin' : 'Staff';
    if (!fullName || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid full name and email address are required.' });
      return;
    }
    const created = await createOrInviteUser({ fullName, email, role });
    res.status(201).json({ user: created });
  } catch (error) {
    handleRouteError(res, error, 'Failed to create staff account.');
  }
});

app.patch('/api/users/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const targetId = parsePositiveInt(req.params.id);
    if (!targetId) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const role =
      req.body?.role === 'Admin'
        ? 'Admin'
        : req.body?.role === 'Staff'
          ? 'Staff'
          : undefined;
    const status =
      req.body?.status === 'Active'
        ? 'Active'
        : req.body?.status === 'Inactive'
          ? 'Inactive'
          : undefined;
    const fullName =
      typeof req.body?.fullName === 'string' && req.body.fullName.trim()
        ? req.body.fullName.trim()
        : undefined;

    const updated = await updateUserAccount(targetId, req.dbUser!.userId, {
      fullName,
      role,
      status,
    });
    res.json({ user: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to update staff account.');
  }
});

// Module 02: Dashboard
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    await seedInitialPharmacyDataIfEmpty(req.dbUser!.userId);
    const data = await getDashboardData();
    res.json(data);
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch dashboard statistics.');
  }
});

// Module 03: Medicines CRUD
app.get('/api/medicines', requireAuth, async (_req, res) => {
  try {
    const rows = await listMedicines();
    res.json({ medicines: rows });
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch medicines.');
  }
});

app.post('/api/medicines', requireAuth, async (req: AuthRequest, res) => {
  try {
    const medicineCode = String(req.body?.medicineCode ?? '').trim().toUpperCase();
    const medicineName = String(req.body?.medicineName ?? '').trim();
    const category = String(req.body?.category ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const manufacturer = String(req.body?.manufacturer ?? '').trim();
    const rawMin = Number(req.body?.minStockLevel ?? 20);
    const minStockLevel = Number.isInteger(rawMin) && rawMin >= 0 ? rawMin : 20;

    if (!medicineCode || !medicineName || !category || !manufacturer) {
      res.status(400).json({
        error: 'Medicine code, name, category, and manufacturer are required.',
      });
      return;
    }

    const created = await createMedicine({
      medicineCode,
      medicineName,
      category,
      description,
      manufacturer,
      minStockLevel,
    });
    res.status(201).json({ medicine: created });
  } catch (error) {
    handleRouteError(res, error, 'Failed to create medicine.');
  }
});

app.put('/api/medicines/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const medicineId = parsePositiveInt(req.params.id);
    if (!medicineId) {
      res.status(400).json({ error: 'Invalid medicine ID.' });
      return;
    }

    const medicineCode = String(req.body?.medicineCode ?? '').trim().toUpperCase();
    const medicineName = String(req.body?.medicineName ?? '').trim();
    const category = String(req.body?.category ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const manufacturer = String(req.body?.manufacturer ?? '').trim();

    if (!medicineCode || !medicineName || !category || !manufacturer) {
      res.status(400).json({
        error: 'Medicine code, name, category, and manufacturer are required.',
      });
      return;
    }

    let minStockLevel: number | undefined;
    if (req.body?.minStockLevel !== undefined) {
      const parsedMin = Number(req.body.minStockLevel);
      if (!Number.isInteger(parsedMin) || parsedMin < 0) {
        res.status(400).json({ error: 'Minimum stock level must be a non-negative integer.' });
        return;
      }
      if (req.dbUser!.role === 'Admin') {
        minStockLevel = parsedMin;
      }
    }

    const updated = await updateMedicine(medicineId, {
      medicineCode,
      medicineName,
      category,
      description,
      manufacturer,
      minStockLevel,
    });
    res.json({ medicine: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to update medicine.');
  }
});

app.delete('/api/medicines/:id', requireAuth, async (req, res) => {
  try {
    const medicineId = parsePositiveInt(req.params.id);
    if (!medicineId) {
      res.status(400).json({ error: 'Invalid medicine ID.' });
      return;
    }
    await deleteMedicine(medicineId);
    res.json({ deleted: true });
  } catch (error) {
    handleRouteError(res, error, 'Failed to delete medicine.');
  }
});

// Module 04: Batches CRUD
app.get('/api/batches', requireAuth, async (_req, res) => {
  try {
    const result = await listBatches();
    res.json(result);
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch batches.');
  }
});

app.post('/api/batches', requireAuth, async (req: AuthRequest, res) => {
  try {
    const medicineId = parsePositiveInt(req.body?.medicineId);
    const supplierId = parsePositiveInt(req.body?.supplierId);
    const batchNumber = String(req.body?.batchNumber ?? '').trim().toUpperCase();
    const quantity = Number(req.body?.quantity);
    const purchaseDate = String(req.body?.purchaseDate ?? '').trim();
    const expiryDate = String(req.body?.expiryDate ?? '').trim();

    if (
      !medicineId ||
      !supplierId ||
      !batchNumber ||
      !Number.isInteger(quantity) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(purchaseDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)
    ) {
      res.status(400).json({
        error: 'Valid medicine, supplier, batch number, integer quantity, and dates are required.',
      });
      return;
    }

    const created = await createBatch(
      { medicineId, supplierId, batchNumber, quantity, purchaseDate, expiryDate },
      req.dbUser!.userId,
    );
    res.status(201).json({ batch: created });
  } catch (error) {
    handleRouteError(res, error, 'Failed to create batch.');
  }
});

app.put('/api/batches/:id', requireAuth, async (req, res) => {
  try {
    const batchId = parsePositiveInt(req.params.id);
    const medicineId = parsePositiveInt(req.body?.medicineId);
    const supplierId = parsePositiveInt(req.body?.supplierId);
    const batchNumber = String(req.body?.batchNumber ?? '').trim().toUpperCase();
    const quantity = Number(req.body?.quantity);
    const purchaseDate = String(req.body?.purchaseDate ?? '').trim();
    const expiryDate = String(req.body?.expiryDate ?? '').trim();

    if (
      !batchId ||
      !medicineId ||
      !supplierId ||
      !batchNumber ||
      !Number.isInteger(quantity) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(purchaseDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)
    ) {
      res.status(400).json({ error: 'All batch fields must be valid.' });
      return;
    }

    const updated = await updateBatch(batchId, {
      medicineId,
      supplierId,
      batchNumber,
      quantity,
      purchaseDate,
      expiryDate,
    });
    res.json({ batch: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to update batch.');
  }
});

app.delete('/api/batches/:id', requireAuth, async (req, res) => {
  try {
    const batchId = parsePositiveInt(req.params.id);
    if (!batchId) {
      res.status(400).json({ error: 'Invalid batch ID.' });
      return;
    }
    await deleteBatch(batchId);
    res.json({ deleted: true });
  } catch (error) {
    handleRouteError(res, error, 'Failed to delete batch.');
  }
});

// Module 05: Expiry Monitoring & Configurable Warning Period
app.get('/api/expiry', requireAuth, async (req, res) => {
  try {
    const queryWarning = Number(req.query.warningDays);
    const warningDays =
      Number.isInteger(queryWarning) && queryWarning > 0 && queryWarning <= 365
        ? queryWarning
        : await getNearExpiryWarningDays();

    const { batches } = await listBatches(warningDays);
    res.json({
      warningDays,
      expiredBatches: batches.filter((b) => b.expiryStatus === 'Expired'),
      nearExpiryBatches: batches.filter((b) => b.expiryStatus === 'Near Expiry'),
      normalBatches: batches.filter((b) => b.expiryStatus === 'Normal'),
    });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load expiry monitoring data.');
  }
});

app.put('/api/settings/expiry-warning', requireAuth, requireAdmin, async (req, res) => {
  try {
    const warningDays = Number(req.body?.warningDays);
    if (!Number.isInteger(warningDays) || warningDays < 1 || warningDays > 365) {
      res.status(400).json({ error: 'Warning period must be between 1 and 365 days.' });
      return;
    }
    const saved = await setNearExpiryWarningDays(warningDays);
    res.json({ warningDays: saved });
  } catch (error) {
    handleRouteError(res, error, 'Failed to save expiry warning period.');
  }
});

// Module 06: Stock Management & Transactional Movements
app.get('/api/stock', requireAuth, async (_req, res) => {
  try {
    const [medRows, batchData, transactions] = await Promise.all([
      listMedicines(),
      listBatches(),
      listStockTransactions(60),
    ]);
    res.json({
      medicines: medRows,
      batches: batchData.batches,
      transactions,
    });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load stock management data.');
  }
});

app.post('/api/stock/transactions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const batchId = parsePositiveInt(req.body?.batchId);
    const rawType = String(req.body?.transactionType ?? '').toUpperCase();
    const quantity = Number(req.body?.quantity);
    const remarks = String(req.body?.remarks ?? '').trim();

    if (
      !batchId ||
      (rawType !== 'IN' && rawType !== 'OUT' && rawType !== 'ADJUST') ||
      !Number.isInteger(quantity)
    ) {
      res.status(400).json({ error: 'Valid batch, transaction type, and integer quantity are required.' });
      return;
    }

    const result = await recordStockTransaction(
      {
        batchId,
        transactionType: rawType as TransactionType,
        quantity,
        remarks,
      },
      req.dbUser!.userId,
    );
    res.status(201).json(result);
  } catch (error) {
    handleRouteError(res, error, 'Failed to record stock transaction.');
  }
});

// Module 07: Suppliers CRUD
app.get('/api/suppliers', requireAuth, async (_req, res) => {
  try {
    const rows = await listSuppliers();
    res.json({ suppliers: rows });
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch suppliers.');
  }
});

app.post('/api/suppliers', requireAuth, async (req, res) => {
  try {
    const supplierName = String(req.body?.supplierName ?? '').trim();
    const contactPerson = String(req.body?.contactPerson ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
    const email = String(req.body?.email ?? '').trim();
    const address = String(req.body?.address ?? '').trim();

    if (!supplierName || !contactPerson || !phone || !email || !address) {
      res.status(400).json({ error: 'All supplier details are required.' });
      return;
    }
    const created = await createSupplier({
      supplierName,
      contactPerson,
      phone,
      email,
      address,
    });
    res.status(201).json({ supplier: created });
  } catch (error) {
    handleRouteError(res, error, 'Failed to create supplier.');
  }
});

app.put('/api/suppliers/:id', requireAuth, async (req, res) => {
  try {
    const supplierId = parsePositiveInt(req.params.id);
    if (!supplierId) {
      res.status(400).json({ error: 'Invalid supplier ID.' });
      return;
    }
    const supplierName = String(req.body?.supplierName ?? '').trim();
    const contactPerson = String(req.body?.contactPerson ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
    const email = String(req.body?.email ?? '').trim();
    const address = String(req.body?.address ?? '').trim();

    if (!supplierName || !contactPerson || !phone || !email || !address) {
      res.status(400).json({ error: 'All supplier details are required.' });
      return;
    }

    const updated = await updateSupplier(supplierId, {
      supplierName,
      contactPerson,
      phone,
      email,
      address,
    });
    res.json({ supplier: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to update supplier.');
  }
});

app.delete('/api/suppliers/:id', requireAuth, async (req, res) => {
  try {
    const supplierId = parsePositiveInt(req.params.id);
    if (!supplierId) {
      res.status(400).json({ error: 'Invalid supplier ID.' });
      return;
    }
    await deleteSupplier(supplierId);
    res.json({ deleted: true });
  } catch (error) {
    handleRouteError(res, error, 'Failed to delete supplier.');
  }
});

// Module 08: Multi-criteria Search & Filter
app.get('/api/search', requireAuth, async (req, res) => {
  try {
    const page = parsePositiveInt(req.query.page) ?? 1;
    const pageSize = Math.min(parsePositiveInt(req.query.pageSize) ?? 10, 50);
    const supplierId = parsePositiveInt(req.query.supplierId) ?? undefined;

    const result = await searchInventory({
      medicineName: typeof req.query.medicineName === 'string' ? req.query.medicineName : undefined,
      batchNumber: typeof req.query.batchNumber === 'string' ? req.query.batchNumber : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      supplierId,
      expiryStatus: (typeof req.query.expiryStatus === 'string' ? req.query.expiryStatus : '') as ExpiryStatus | '',
      stockStatus: (typeof req.query.stockStatus === 'string' ? req.query.stockStatus : '') as StockStatus | '',
      purchaseDateFrom: typeof req.query.purchaseDateFrom === 'string' ? req.query.purchaseDateFrom : undefined,
      purchaseDateTo: typeof req.query.purchaseDateTo === 'string' ? req.query.purchaseDateTo : undefined,
      expiryDateFrom: typeof req.query.expiryDateFrom === 'string' ? req.query.expiryDateFrom : undefined,
      expiryDateTo: typeof req.query.expiryDateTo === 'string' ? req.query.expiryDateTo : undefined,
      page,
      pageSize,
    });

    res.json(result);
  } catch (error) {
    handleRouteError(res, error, 'Failed to search inventory.');
  }
});

// Module 09: Reports
app.get('/api/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawType = String(req.query.type ?? 'total_inventory');
    const allowed: ReportType[] = [
      'total_inventory',
      'batch_wise',
      'expired',
      'near_expiry',
      'low_stock',
      'supplier_wise',
    ];
    if (!allowed.includes(rawType as ReportType)) {
      res.status(400).json({ error: 'Invalid report type.' });
      return;
    }

    const report = await generateReport({
      reportType: rawType as ReportType,
      dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
      dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
      generatedBy: req.dbUser!.fullName,
    });
    res.json(report);
  } catch (error) {
    handleRouteError(res, error, 'Failed to generate inventory report.');
  }
});

const PORT = 3000;

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediTrack server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
