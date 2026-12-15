import { and, asc, count, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appSettings,
  medicineBatches,
  medicines,
  stockTransactions,
  suppliers,
  users,
} from './schema.ts';
import type {
  AppUser,
  DashboardData,
  ExpiryStatus,
  Medicine,
  MedicineBatch,
  ReportResponse,
  ReportType,
  StockStatus,
  StockTransaction,
  Supplier,
  TransactionType,
} from '../types/meditrack.ts';

export class ApiError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(baseDate: Date, days: number): string {
  const copy = new Date(baseDate.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy.toISOString().slice(0, 10);
}

export function computeDaysRemaining(expiryDate: string, todayStr: string): number {
  const expMs = Date.parse(`${expiryDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  return Math.round((expMs - todayMs) / 86400000);
}

export function computeExpiryStatus(
  expiryDate: string,
  warningDays: number,
  todayStr: string,
): ExpiryStatus {
  if (expiryDate < todayStr) return 'Expired';
  const days = computeDaysRemaining(expiryDate, todayStr);
  if (days <= warningDays) return 'Near Expiry';
  return 'Normal';
}

export function computeStockStatus(
  availableStock: number,
  minStockLevel: number,
): StockStatus {
  if (availableStock <= 0) return 'Out of Stock';
  if (availableStock < minStockLevel) return 'Low Stock';
  return 'In Stock';
}

export async function getNearExpiryWarningDays(): Promise<number> {
  try {
    const rows = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, 'near_expiry_days'))
      .limit(1);
    if (rows.length === 0) return 30;
    const parsed = Number.parseInt(rows[0].value, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
  } catch (error) {
    console.error('Failed to read near_expiry_days setting:', error);
    throw new Error('Failed to load application settings.', { cause: error });
  }
}

export async function setNearExpiryWarningDays(days: number): Promise<number> {
  try {
    await db
      .insert(appSettings)
      .values({
        key: 'near_expiry_days',
        value: String(days),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { value: String(days), updatedAt: new Date() },
      });
    return days;
  } catch (error) {
    console.error('Failed to update near_expiry_days setting:', error);
    throw new Error('Failed to update expiry warning threshold.', { cause: error });
  }
}

export async function seedInitialPharmacyDataIfEmpty(actorUserId: number): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const medCountRes = await tx.select({ value: count() }).from(medicines);
      const supCountRes = await tx.select({ value: count() }).from(suppliers);
      const medCount = Number(medCountRes[0]?.value ?? 0);
      const supCount = Number(supCountRes[0]?.value ?? 0);

      if (medCount > 0 || supCount > 0) {
        return;
      }

      await tx
        .insert(appSettings)
        .values({ key: 'near_expiry_days', value: '30' })
        .onConflictDoNothing();

      const insertedSuppliers = await tx
        .insert(suppliers)
        .values([
          {
            supplierName: 'MedCore Pharma Distributors',
            contactPerson: 'Arjun Menon',
            phone: '+91 98450 22104',
            email: 'orders@medcorepharma.example.com',
            address: '42 Industrial Estate, Phase II, Bengaluru 560058',
          },
          {
            supplierName: 'Apex Lifesciences Supply',
            contactPerson: 'Priya Nair',
            phone: '+91 98201 44390',
            email: 'dispatch@apexlifesciences.example.com',
            address: '118 Healthcare Logistics Park, Navi Mumbai 400705',
          },
          {
            supplierName: 'Veridian Cold-Chain Logistics',
            contactPerson: 'Rohan Kulkarni',
            phone: '+91 97654 88120',
            email: 'coldchain@veridianmed.example.com',
            address: '19 Biotech Corridor, Hyderabad 500081',
          },
          {
            supplierName: 'CareWell Generics Co.',
            contactPerson: 'Meera Krishnan',
            phone: '+91 94440 19823',
            email: 'supply@carewellgenerics.example.com',
            address: '77 Anna Salai Medical Plaza, Chennai 600002',
          },
        ])
        .returning();

      const insertedMedicines = await tx
        .insert(medicines)
        .values([
          {
            medicineCode: 'MED-AMX500',
            medicineName: 'Amoxicillin 500mg Capsules',
            category: 'Antibiotics',
            description: 'Broad-spectrum penicillin antibiotic capsules, blister strip of 10.',
            manufacturer: 'Cipla Ltd',
            minStockLevel: 120,
          },
          {
            medicineCode: 'MED-PCM650',
            medicineName: 'Paracetamol 650mg Tablets',
            category: 'Analgesics',
            description: 'Antipyretic and analgesic film-coated tablets.',
            manufacturer: 'GSK Pharmaceuticals',
            minStockLevel: 200,
          },
          {
            medicineCode: 'MED-MET500',
            medicineName: 'Metformin HCl 500mg SR',
            category: 'Antidiabetics',
            description: 'Sustained-release oral antihyperglycemic tablets.',
            manufacturer: 'Sun Pharma',
            minStockLevel: 150,
          },
          {
            medicineCode: 'MED-ATV020',
            medicineName: 'Atorvastatin 20mg Tablets',
            category: 'Cardiovascular',
            description: 'HMG-CoA reductase inhibitor lipid-lowering tablets.',
            manufacturer: 'Dr. Reddy’s Laboratories',
            minStockLevel: 100,
          },
          {
            medicineCode: 'MED-OMP020',
            medicineName: 'Omeprazole 20mg Capsules',
            category: 'Gastrointestinal',
            description: 'Delayed-release proton pump inhibitor capsules.',
            manufacturer: 'Lupin Limited',
            minStockLevel: 100,
          },
          {
            medicineCode: 'MED-AZM250',
            medicineName: 'Azithromycin 250mg Tablets',
            category: 'Antibiotics',
            description: 'Macrolide antibiotic film-coated tablets, pack of 6.',
            manufacturer: 'Alkem Laboratories',
            minStockLevel: 80,
          },
          {
            medicineCode: 'MED-INS100',
            medicineName: 'Insulin Glargine 100 IU/mL',
            category: 'Endocrinology',
            description: 'Long-acting insulin analog prefilled pen (2-8°C storage).',
            manufacturer: 'Biocon Biologics',
            minStockLevel: 30,
          },
          {
            medicineCode: 'MED-CTZ010',
            medicineName: 'Cetirizine 10mg Tablets',
            category: 'Antihistamines',
            description: 'Second-generation non-sedating antihistamine.',
            manufacturer: 'Cipla Ltd',
            minStockLevel: 100,
          },
        ])
        .returning();

      const today = new Date();
      const s1 = insertedSuppliers[0].supplierId;
      const s2 = insertedSuppliers[1].supplierId;
      const s3 = insertedSuppliers[2].supplierId;
      const s4 = insertedSuppliers[3].supplierId;

      const [mAmx, mPcm, mMet, mAtv, mOmp, mAzm, mIns, mCtz] = insertedMedicines;

      const insertedBatches = await tx
        .insert(medicineBatches)
        .values([
          {
            medicineId: mAmx.medicineId,
            supplierId: s1,
            batchNumber: 'AMX-2509A',
            quantity: 45,
            purchaseDate: addDaysIso(today, -360),
            expiryDate: addDaysIso(today, -12), // Expired
          },
          {
            medicineId: mAmx.medicineId,
            supplierId: s1,
            batchNumber: 'AMX-2604B',
            quantity: 280,
            purchaseDate: addDaysIso(today, -60),
            expiryDate: addDaysIso(today, 290), // Normal
          },
          {
            medicineId: mPcm.medicineId,
            supplierId: s4,
            batchNumber: 'PCM-2601C',
            quantity: 140,
            purchaseDate: addDaysIso(today, -180),
            expiryDate: addDaysIso(today, 14), // Near Expiry
          },
          {
            medicineId: mPcm.medicineId,
            supplierId: s4,
            batchNumber: 'PCM-2608D',
            quantity: 420,
            purchaseDate: addDaysIso(today, -30),
            expiryDate: addDaysIso(today, 340), // Normal
          },
          {
            medicineId: mMet.medicineId,
            supplierId: s2,
            batchNumber: 'MET-2603E',
            quantity: 95, // Low Stock (<150)
            purchaseDate: addDaysIso(today, -95),
            expiryDate: addDaysIso(today, 185),
          },
          {
            medicineId: mAtv.medicineId,
            supplierId: s2,
            batchNumber: 'ATV-2511F',
            quantity: 60,
            purchaseDate: addDaysIso(today, -210),
            expiryDate: addDaysIso(today, 9), // Near Expiry
          },
          {
            medicineId: mAtv.medicineId,
            supplierId: s2,
            batchNumber: 'ATV-2607G',
            quantity: 175,
            purchaseDate: addDaysIso(today, -40),
            expiryDate: addDaysIso(today, 240),
          },
          {
            medicineId: mOmp.medicineId,
            supplierId: s1,
            batchNumber: 'OMP-2506H',
            quantity: 30,
            purchaseDate: addDaysIso(today, -400),
            expiryDate: addDaysIso(today, -28), // Expired & only batch -> Out of usable stock!
          },
          {
            medicineId: mAzm.medicineId,
            supplierId: s4,
            batchNumber: 'AZM-2602J',
            quantity: 48, // Low stock (<80)
            purchaseDate: addDaysIso(today, -110),
            expiryDate: addDaysIso(today, 22), // Near Expiry
          },
          {
            medicineId: mIns.medicineId,
            supplierId: s3,
            batchNumber: 'INS-2609K',
            quantity: 52,
            purchaseDate: addDaysIso(today, -20),
            expiryDate: addDaysIso(today, 150),
          },
          {
            medicineId: mCtz.medicineId,
            supplierId: s4,
            batchNumber: 'CTZ-2606L',
            quantity: 210,
            purchaseDate: addDaysIso(today, -50),
            expiryDate: addDaysIso(today, 310),
          },
        ])
        .returning();

      await tx.insert(stockTransactions).values(
        insertedBatches.map((batch) => ({
          batchId: batch.batchId,
          transactionType: 'IN',
          quantity: batch.quantity,
          userId: actorUserId,
          remarks: 'Opening pharmacy inventory batch receipt',
        })),
      );
    });
  } catch (error) {
    console.error('Initial pharmacy seed failed:', error);
  }
}

export async function listMedicines(): Promise<Medicine[]> {
  try {
    const todayStr = getTodayIsoDate();
    const medRows = await db
      .select()
      .from(medicines)
      .orderBy(asc(medicines.medicineName));
    const batchRows = await db.select().from(medicineBatches);

    const agg = new Map<
      number,
      { availableStock: number; expiredStock: number; batchCount: number }
    >();

    for (const b of batchRows) {
      const current = agg.get(b.medicineId) ?? {
        availableStock: 0,
        expiredStock: 0,
        batchCount: 0,
      };
      current.batchCount += 1;
      if (b.expiryDate < todayStr) {
        current.expiredStock += b.quantity;
      } else {
        current.availableStock += b.quantity;
      }
      agg.set(b.medicineId, current);
    }

    return medRows.map((m) => {
      const stats = agg.get(m.medicineId) ?? {
        availableStock: 0,
        expiredStock: 0,
        batchCount: 0,
      };
      return {
        medicineId: m.medicineId,
        medicineCode: m.medicineCode,
        medicineName: m.medicineName,
        category: m.category,
        description: m.description,
        manufacturer: m.manufacturer,
        minStockLevel: m.minStockLevel,
        createdAt: m.createdAt.toISOString(),
        updatedAt: m.updatedAt.toISOString(),
        availableStock: stats.availableStock,
        expiredStock: stats.expiredStock,
        totalStock: stats.availableStock + stats.expiredStock,
        batchCount: stats.batchCount,
        stockStatus: computeStockStatus(stats.availableStock, m.minStockLevel),
      };
    });
  } catch (error) {
    console.error('listMedicines failed:', error);
    throw new Error('Failed to load medicines.', { cause: error });
  }
}

export async function createMedicine(input: {
  medicineCode: string;
  medicineName: string;
  category: string;
  description: string;
  manufacturer: string;
  minStockLevel: number;
}): Promise<Medicine> {
  try {
    const existing = await db
      .select({ id: medicines.medicineId })
      .from(medicines)
      .where(eq(medicines.medicineCode, input.medicineCode))
      .limit(1);
    if (existing.length > 0) {
      throw new ApiError(409, `Medicine code "${input.medicineCode}" already exists.`);
    }

    const inserted = await db
      .insert(medicines)
      .values({
        medicineCode: input.medicineCode,
        medicineName: input.medicineName,
        category: input.category,
        description: input.description,
        manufacturer: input.manufacturer,
        minStockLevel: input.minStockLevel,
      })
      .returning();

    const m = inserted[0];
    return {
      medicineId: m.medicineId,
      medicineCode: m.medicineCode,
      medicineName: m.medicineName,
      category: m.category,
      description: m.description,
      manufacturer: m.manufacturer,
      minStockLevel: m.minStockLevel,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
      availableStock: 0,
      expiredStock: 0,
      totalStock: 0,
      batchCount: 0,
      stockStatus: computeStockStatus(0, m.minStockLevel),
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('createMedicine failed:', error);
    throw new Error('Failed to create medicine.', { cause: error });
  }
}

export async function updateMedicine(
  medicineId: number,
  input: {
    medicineCode: string;
    medicineName: string;
    category: string;
    description: string;
    manufacturer: string;
    minStockLevel?: number;
  },
): Promise<Medicine> {
  try {
    const existing = await db
      .select()
      .from(medicines)
      .where(eq(medicines.medicineId, medicineId))
      .limit(1);
    if (existing.length === 0) {
      throw new ApiError(404, 'Medicine not found.');
    }

    const duplicateCode = await db
      .select({ id: medicines.medicineId })
      .from(medicines)
      .where(
        and(
          eq(medicines.medicineCode, input.medicineCode),
          sql`${medicines.medicineId} <> ${medicineId}`,
        ),
      )
      .limit(1);
    if (duplicateCode.length > 0) {
      throw new ApiError(409, `Medicine code "${input.medicineCode}" is already in use.`);
    }

    await db
      .update(medicines)
      .set({
        medicineCode: input.medicineCode,
        medicineName: input.medicineName,
        category: input.category,
        description: input.description,
        manufacturer: input.manufacturer,
        ...(input.minStockLevel !== undefined
          ? { minStockLevel: input.minStockLevel }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(medicines.medicineId, medicineId));

    const all = await listMedicines();
    const updated = all.find((m) => m.medicineId === medicineId);
    if (!updated) throw new ApiError(404, 'Medicine not found.');
    return updated;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('updateMedicine failed:', error);
    throw new Error('Failed to update medicine.', { cause: error });
  }
}

export async function deleteMedicine(medicineId: number): Promise<void> {
  try {
    const batchCountRes = await db
      .select({ value: count() })
      .from(medicineBatches)
      .where(eq(medicineBatches.medicineId, medicineId));
    const batches = Number(batchCountRes[0]?.value ?? 0);
    if (batches > 0) {
      throw new ApiError(
        409,
        `Cannot delete medicine because ${batches} batch record(s) depend on it.`,
      );
    }

    const deleted = await db
      .delete(medicines)
      .where(eq(medicines.medicineId, medicineId))
      .returning();
    if (deleted.length === 0) {
      throw new ApiError(404, 'Medicine not found.');
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('deleteMedicine failed:', error);
    throw new Error('Failed to delete medicine.', { cause: error });
  }
}

export async function listSuppliers(): Promise<Supplier[]> {
  try {
    const supRows = await db
      .select()
      .from(suppliers)
      .orderBy(asc(suppliers.supplierName));
    const batchCounts = await db
      .select({
        supplierId: medicineBatches.supplierId,
        value: count(),
      })
      .from(medicineBatches)
      .groupBy(medicineBatches.supplierId);

    const countMap = new Map<number, number>(
      batchCounts.map((b) => [b.supplierId, Number(b.value)]),
    );

    return supRows.map((s) => ({
      supplierId: s.supplierId,
      supplierName: s.supplierName,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
      address: s.address,
      createdAt: s.createdAt.toISOString(),
      batchCount: countMap.get(s.supplierId) ?? 0,
    }));
  } catch (error) {
    console.error('listSuppliers failed:', error);
    throw new Error('Failed to load suppliers.', { cause: error });
  }
}

export async function createSupplier(input: {
  supplierName: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
}): Promise<Supplier> {
  try {
    const inserted = await db.insert(suppliers).values(input).returning();
    const s = inserted[0];
    return {
      supplierId: s.supplierId,
      supplierName: s.supplierName,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
      address: s.address,
      createdAt: s.createdAt.toISOString(),
      batchCount: 0,
    };
  } catch (error) {
    console.error('createSupplier failed:', error);
    throw new Error('Failed to create supplier.', { cause: error });
  }
}

export async function updateSupplier(
  supplierId: number,
  input: {
    supplierName: string;
    contactPerson: string;
    phone: string;
    email: string;
    address: string;
  },
): Promise<Supplier> {
  try {
    const updated = await db
      .update(suppliers)
      .set(input)
      .where(eq(suppliers.supplierId, supplierId))
      .returning();
    if (updated.length === 0) {
      throw new ApiError(404, 'Supplier not found.');
    }
    const all = await listSuppliers();
    const found = all.find((s) => s.supplierId === supplierId);
    if (!found) throw new ApiError(404, 'Supplier not found.');
    return found;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('updateSupplier failed:', error);
    throw new Error('Failed to update supplier.', { cause: error });
  }
}

export async function deleteSupplier(supplierId: number): Promise<void> {
  try {
    const batchCountRes = await db
      .select({ value: count() })
      .from(medicineBatches)
      .where(eq(medicineBatches.supplierId, supplierId));
    const batches = Number(batchCountRes[0]?.value ?? 0);
    if (batches > 0) {
      throw new ApiError(
        409,
        `Cannot delete supplier because ${batches} medicine batch(es) are linked to it.`,
      );
    }

    const deleted = await db
      .delete(suppliers)
      .where(eq(suppliers.supplierId, supplierId))
      .returning();
    if (deleted.length === 0) {
      throw new ApiError(404, 'Supplier not found.');
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('deleteSupplier failed:', error);
    throw new Error('Failed to delete supplier.', { cause: error });
  }
}

export async function listBatches(warningDaysOverride?: number): Promise<{
  warningDays: number;
  batches: MedicineBatch[];
}> {
  try {
    const warningDays = warningDaysOverride ?? (await getNearExpiryWarningDays());
    const todayStr = getTodayIsoDate();

    const rows = await db
      .select({
        batchId: medicineBatches.batchId,
        medicineId: medicineBatches.medicineId,
        medicineCode: medicines.medicineCode,
        medicineName: medicines.medicineName,
        category: medicines.category,
        supplierId: medicineBatches.supplierId,
        supplierName: suppliers.supplierName,
        batchNumber: medicineBatches.batchNumber,
        quantity: medicineBatches.quantity,
        purchaseDate: medicineBatches.purchaseDate,
        expiryDate: medicineBatches.expiryDate,
        createdAt: medicineBatches.createdAt,
        updatedAt: medicineBatches.updatedAt,
      })
      .from(medicineBatches)
      .innerJoin(medicines, eq(medicineBatches.medicineId, medicines.medicineId))
      .innerJoin(suppliers, eq(medicineBatches.supplierId, suppliers.supplierId))
      .orderBy(asc(medicineBatches.expiryDate), asc(medicines.medicineName));

    const batches: MedicineBatch[] = rows.map((r) => ({
      batchId: r.batchId,
      medicineId: r.medicineId,
      medicineCode: r.medicineCode,
      medicineName: r.medicineName,
      category: r.category,
      supplierId: r.supplierId,
      supplierName: r.supplierName,
      batchNumber: r.batchNumber,
      quantity: r.quantity,
      purchaseDate: r.purchaseDate,
      expiryDate: r.expiryDate,
      expiryStatus: computeExpiryStatus(r.expiryDate, warningDays, todayStr),
      daysRemaining: computeDaysRemaining(r.expiryDate, todayStr),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));

    return { warningDays, batches };
  } catch (error) {
    console.error('listBatches failed:', error);
    throw new Error('Failed to load medicine batches.', { cause: error });
  }
}

export async function createBatch(
  input: {
    medicineId: number;
    supplierId: number;
    batchNumber: string;
    quantity: number;
    purchaseDate: string;
    expiryDate: string;
  },
  actorUserId: number,
): Promise<MedicineBatch> {
  try {
    if (input.quantity < 0) {
      throw new ApiError(400, 'Batch quantity cannot be negative.');
    }
    if (input.expiryDate <= input.purchaseDate) {
      throw new ApiError(400, 'Expiry date must be later than purchase date.');
    }

    const duplicate = await db
      .select({ id: medicineBatches.batchId })
      .from(medicineBatches)
      .where(
        and(
          eq(medicineBatches.medicineId, input.medicineId),
          eq(medicineBatches.batchNumber, input.batchNumber),
        ),
      )
      .limit(1);
    if (duplicate.length > 0) {
      throw new ApiError(
        409,
        `Batch number "${input.batchNumber}" already exists for this medicine.`,
      );
    }

    const createdId = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(medicineBatches)
        .values({
          medicineId: input.medicineId,
          supplierId: input.supplierId,
          batchNumber: input.batchNumber,
          quantity: input.quantity,
          purchaseDate: input.purchaseDate,
          expiryDate: input.expiryDate,
        })
        .returning();

      const batch = inserted[0];
      if (input.quantity > 0) {
        await tx.insert(stockTransactions).values({
          batchId: batch.batchId,
          transactionType: 'IN',
          quantity: input.quantity,
          userId: actorUserId,
          remarks: 'Initial batch stock received',
        });
      }
      return batch.batchId;
    });

    const { batches } = await listBatches();
    const created = batches.find((b) => b.batchId === createdId);
    if (!created) throw new ApiError(404, 'Created batch not found.');
    return created;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('createBatch failed:', error);
    throw new Error('Failed to create batch.', { cause: error });
  }
}

export async function updateBatch(
  batchId: number,
  input: {
    medicineId: number;
    supplierId: number;
    batchNumber: string;
    quantity: number;
    purchaseDate: string;
    expiryDate: string;
  },
): Promise<MedicineBatch> {
  try {
    if (input.quantity < 0) {
      throw new ApiError(400, 'Batch quantity cannot be negative.');
    }
    if (input.expiryDate <= input.purchaseDate) {
      throw new ApiError(400, 'Expiry date must be later than purchase date.');
    }

    const existing = await db
      .select()
      .from(medicineBatches)
      .where(eq(medicineBatches.batchId, batchId))
      .limit(1);
    if (existing.length === 0) {
      throw new ApiError(404, 'Batch not found.');
    }

    const duplicate = await db
      .select({ id: medicineBatches.batchId })
      .from(medicineBatches)
      .where(
        and(
          eq(medicineBatches.medicineId, input.medicineId),
          eq(medicineBatches.batchNumber, input.batchNumber),
          sql`${medicineBatches.batchId} <> ${batchId}`,
        ),
      )
      .limit(1);
    if (duplicate.length > 0) {
      throw new ApiError(
        409,
        `Batch number "${input.batchNumber}" already exists for this medicine.`,
      );
    }

    await db
      .update(medicineBatches)
      .set({
        medicineId: input.medicineId,
        supplierId: input.supplierId,
        batchNumber: input.batchNumber,
        quantity: input.quantity,
        purchaseDate: input.purchaseDate,
        expiryDate: input.expiryDate,
        updatedAt: new Date(),
      })
      .where(eq(medicineBatches.batchId, batchId));

    const { batches } = await listBatches();
    const updated = batches.find((b) => b.batchId === batchId);
    if (!updated) throw new ApiError(404, 'Batch not found.');
    return updated;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('updateBatch failed:', error);
    throw new Error('Failed to update batch.', { cause: error });
  }
}

export async function deleteBatch(batchId: number): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(medicineBatches)
        .where(eq(medicineBatches.batchId, batchId))
        .limit(1);
      if (existing.length === 0) {
        throw new ApiError(404, 'Batch not found.');
      }

      const txHistory = await tx
        .select()
        .from(stockTransactions)
        .where(eq(stockTransactions.batchId, batchId));

      const hasMovementHistory = txHistory.some(
        (t) =>
          t.transactionType !== 'IN' ||
          t.remarks !== 'Initial batch stock received',
      );

      if (hasMovementHistory || txHistory.length > 1) {
        throw new ApiError(
          409,
          'Cannot delete batch because stock movement transactions are recorded against it.',
        );
      }

      if (txHistory.length > 0) {
        await tx
          .delete(stockTransactions)
          .where(eq(stockTransactions.batchId, batchId));
      }

      await tx
        .delete(medicineBatches)
        .where(eq(medicineBatches.batchId, batchId));
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('deleteBatch failed:', error);
    throw new Error('Failed to delete batch.', { cause: error });
  }
}

export async function listStockTransactions(limit = 50): Promise<StockTransaction[]> {
  try {
    const rows = await db
      .select({
        transactionId: stockTransactions.transactionId,
        batchId: stockTransactions.batchId,
        batchNumber: medicineBatches.batchNumber,
        medicineId: medicines.medicineId,
        medicineName: medicines.medicineName,
        medicineCode: medicines.medicineCode,
        transactionType: stockTransactions.transactionType,
        quantity: stockTransactions.quantity,
        transactionDate: stockTransactions.transactionDate,
        userId: stockTransactions.userId,
        userName: users.fullName,
        remarks: stockTransactions.remarks,
      })
      .from(stockTransactions)
      .innerJoin(
        medicineBatches,
        eq(stockTransactions.batchId, medicineBatches.batchId),
      )
      .innerJoin(medicines, eq(medicineBatches.medicineId, medicines.medicineId))
      .innerJoin(users, eq(stockTransactions.userId, users.userId))
      .orderBy(desc(stockTransactions.transactionDate), desc(stockTransactions.transactionId))
      .limit(limit);

    return rows.map((r) => ({
      transactionId: r.transactionId,
      batchId: r.batchId,
      batchNumber: r.batchNumber,
      medicineId: r.medicineId,
      medicineName: r.medicineName,
      medicineCode: r.medicineCode,
      transactionType: r.transactionType as TransactionType,
      quantity: r.quantity,
      transactionDate: r.transactionDate.toISOString(),
      userId: r.userId,
      userName: r.userName,
      remarks: r.remarks,
    }));
  } catch (error) {
    console.error('listStockTransactions failed:', error);
    throw new Error('Failed to load stock transactions.', { cause: error });
  }
}

export async function recordStockTransaction(
  input: {
    batchId: number;
    transactionType: TransactionType;
    quantity: number;
    remarks: string;
  },
  actorUserId: number,
): Promise<{ batchQuantity: number }> {
  try {
    const todayStr = getTodayIsoDate();

    return await db.transaction(async (tx) => {
      const batchRows = await tx
        .select()
        .from(medicineBatches)
        .where(eq(medicineBatches.batchId, input.batchId))
        .limit(1);

      if (batchRows.length === 0) {
        throw new ApiError(404, 'Selected batch not found.');
      }

      const batch = batchRows[0];
      let nextQuantity = batch.quantity;
      let recordedQuantity = input.quantity;

      if (input.transactionType === 'IN') {
        if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
          throw new ApiError(400, 'Stock receipt quantity must be greater than zero.');
        }
        nextQuantity = batch.quantity + input.quantity;
      } else if (input.transactionType === 'OUT') {
        if (batch.expiryDate < todayStr) {
          throw new ApiError(
            400,
            'Expired batch stock cannot be issued or sold. Use an adjustment/disposal entry instead.',
          );
        }
        if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
          throw new ApiError(400, 'Issuance quantity must be greater than zero.');
        }
        if (batch.quantity - input.quantity < 0) {
          throw new ApiError(
            400,
            `Insufficient stock in batch ${batch.batchNumber} (available: ${batch.quantity}).`,
          );
        }
        nextQuantity = batch.quantity - input.quantity;
      } else if (input.transactionType === 'ADJUST') {
        if (!Number.isInteger(input.quantity) || input.quantity < 0) {
          throw new ApiError(400, 'Adjusted stock quantity cannot be negative.');
        }
        nextQuantity = input.quantity;
        recordedQuantity = Math.abs(input.quantity - batch.quantity);
      } else {
        throw new ApiError(400, 'Invalid transaction type.');
      }

      await tx
        .update(medicineBatches)
        .set({
          quantity: nextQuantity,
          updatedAt: new Date(),
        })
        .where(eq(medicineBatches.batchId, batch.batchId));

      await tx.insert(stockTransactions).values({
        batchId: batch.batchId,
        transactionType: input.transactionType,
        quantity: recordedQuantity,
        userId: actorUserId,
        remarks:
          input.transactionType === 'ADJUST'
            ? `${input.remarks ? `${input.remarks} ` : ''}(Adjusted ${batch.quantity} → ${nextQuantity})`.trim()
            : input.remarks,
      });

      return { batchQuantity: nextQuantity };
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('recordStockTransaction failed:', error);
    throw new Error('Failed to record stock transaction.', { cause: error });
  }
}

export async function getDashboardData(): Promise<DashboardData> {
  try {
    const [allMedicines, batchData, recentTransactions] = await Promise.all([
      listMedicines(),
      listBatches(),
      listStockTransactions(8),
    ]);

    const { warningDays, batches } = batchData;
    const totalAvailableStock = allMedicines.reduce(
      (sum, m) => sum + m.availableStock,
      0,
    );

    const expiredAlerts = batches.filter(
      (b) => b.expiryStatus === 'Expired' && b.quantity > 0,
    );
    const nearExpiryAlerts = batches.filter(
      (b) => b.expiryStatus === 'Near Expiry' && b.quantity > 0,
    );
    const lowStockAlerts = allMedicines.filter(
      (m) => m.stockStatus === 'Low Stock' || m.stockStatus === 'Out of Stock',
    );
    const outOfStockCount = allMedicines.filter(
      (m) => m.stockStatus === 'Out of Stock',
    ).length;

    const recentMedicines = [...allMedicines]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 5);

    const catMap = new Map<string, { availableStock: number; medicineCount: number }>();
    for (const m of allMedicines) {
      const current = catMap.get(m.category) ?? {
        availableStock: 0,
        medicineCount: 0,
      };
      current.availableStock += m.availableStock;
      current.medicineCount += 1;
      catMap.set(m.category, current);
    }

    const categoryBreakdown = Array.from(catMap.entries())
      .map(([category, vals]) => ({
        category,
        availableStock: vals.availableStock,
        medicineCount: vals.medicineCount,
      }))
      .sort((a, b) => b.availableStock - a.availableStock);

    return {
      warningDays,
      summary: {
        totalMedicines: allMedicines.length,
        totalBatches: batches.length,
        totalAvailableStock,
        expiredBatchCount: batches.filter((b) => b.expiryStatus === 'Expired').length,
        nearExpiryBatchCount: batches.filter(
          (b) => b.expiryStatus === 'Near Expiry',
        ).length,
        lowStockMedicineCount: lowStockAlerts.length,
        outOfStockMedicineCount: outOfStockCount,
      },
      recentMedicines,
      recentTransactions,
      nearExpiryAlerts,
      expiredAlerts,
      lowStockAlerts,
      categoryBreakdown,
    };
  } catch (error) {
    console.error('getDashboardData failed:', error);
    throw new Error('Failed to load dashboard data.', { cause: error });
  }
}

export async function searchInventory(params: {
  medicineName?: string;
  batchNumber?: string;
  category?: string;
  supplierId?: number;
  expiryStatus?: ExpiryStatus | '';
  stockStatus?: StockStatus | '';
  purchaseDateFrom?: string;
  purchaseDateTo?: string;
  expiryDateFrom?: string;
  expiryDateTo?: string;
  page: number;
  pageSize: number;
}): Promise<{
  warningDays: number;
  total: number;
  page: number;
  pageSize: number;
  categories: string[];
  results: Array<MedicineBatch & { minStockLevel: number; availableMedicineStock: number; stockStatus: StockStatus }>;
}> {
  try {
    const [medList, batchData] = await Promise.all([
      listMedicines(),
      listBatches(),
    ]);
    const medMap = new Map<number, Medicine>(
      medList.map((m) => [m.medicineId, m]),
    );
    const categories = Array.from(
      new Set(medList.map((m) => m.category)),
    ).sort();

    // Also use parameterized DB conditions for core text/date/supplier filters
    const conditions = [];
    if (params.medicineName?.trim()) {
      conditions.push(ilike(medicines.medicineName, `%${params.medicineName.trim()}%`));
    }
    if (params.batchNumber?.trim()) {
      conditions.push(ilike(medicineBatches.batchNumber, `%${params.batchNumber.trim()}%`));
    }
    if (params.category?.trim()) {
      conditions.push(eq(medicines.category, params.category.trim()));
    }
    if (params.supplierId && Number.isFinite(params.supplierId)) {
      conditions.push(eq(medicineBatches.supplierId, params.supplierId));
    }
    if (params.purchaseDateFrom?.trim()) {
      conditions.push(gte(medicineBatches.purchaseDate, params.purchaseDateFrom.trim()));
    }
    if (params.purchaseDateTo?.trim()) {
      conditions.push(lte(medicineBatches.purchaseDate, params.purchaseDateTo.trim()));
    }
    if (params.expiryDateFrom?.trim()) {
      conditions.push(gte(medicineBatches.expiryDate, params.expiryDateFrom.trim()));
    }
    if (params.expiryDateTo?.trim()) {
      conditions.push(lte(medicineBatches.expiryDate, params.expiryDateTo.trim()));
    }

    const dbMatched = await db
      .select({ batchId: medicineBatches.batchId })
      .from(medicineBatches)
      .innerJoin(medicines, eq(medicineBatches.medicineId, medicines.medicineId))
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    const matchedIds = new Set(dbMatched.map((r) => r.batchId));

    let filtered = batchData.batches
      .filter((b) => matchedIds.has(b.batchId))
      .map((b) => {
        const med = medMap.get(b.medicineId);
        return {
          ...b,
          minStockLevel: med?.minStockLevel ?? 0,
          availableMedicineStock: med?.availableStock ?? 0,
          stockStatus: med?.stockStatus ?? 'In Stock',
        };
      });

    if (params.expiryStatus) {
      filtered = filtered.filter((b) => b.expiryStatus === params.expiryStatus);
    }
    if (params.stockStatus) {
      filtered = filtered.filter((b) => b.stockStatus === params.stockStatus);
    }

    const total = filtered.length;
    const offset = (params.page - 1) * params.pageSize;
    const paginated = filtered.slice(offset, offset + params.pageSize);

    return {
      warningDays: batchData.warningDays,
      total,
      page: params.page,
      pageSize: params.pageSize,
      categories,
      results: paginated,
    };
  } catch (error) {
    console.error('searchInventory failed:', error);
    throw new Error('Failed to search inventory records.', { cause: error });
  }
}

export async function generateReport(params: {
  reportType: ReportType;
  dateFrom?: string;
  dateTo?: string;
  generatedBy: string;
}): Promise<ReportResponse> {
  try {
    const [allMedicines, batchData, allSuppliers] = await Promise.all([
      listMedicines(),
      listBatches(),
      listSuppliers(),
    ]);

    const { warningDays, batches } = batchData;
    const dateFrom = params.dateFrom?.trim() || null;
    const dateTo = params.dateTo?.trim() || null;

    const filterBatchByDate = (b: MedicineBatch, field: 'purchaseDate' | 'expiryDate') => {
      const val = b[field];
      if (dateFrom && val < dateFrom) return false;
      if (dateTo && val > dateTo) return false;
      return true;
    };

    const generatedAt = new Date().toISOString();

    if (params.reportType === 'total_inventory') {
      const rows = allMedicines
        .filter((m) => {
          const created = m.createdAt.slice(0, 10);
          if (dateFrom && created < dateFrom) return false;
          if (dateTo && created > dateTo) return false;
          return true;
        })
        .map((m) => ({
          medicineCode: m.medicineCode,
          medicineName: m.medicineName,
          category: m.category,
          manufacturer: m.manufacturer,
          batchCount: m.batchCount,
          availableStock: m.availableStock,
          expiredStock: m.expiredStock,
          minStockLevel: m.minStockLevel,
          stockStatus: m.stockStatus,
        }));

      return {
        reportType: 'total_inventory',
        title: 'Total Medicine Inventory Report',
        generatedAt,
        generatedBy: params.generatedBy,
        warningDays,
        dateFrom,
        dateTo,
        columns: [
          { key: 'medicineCode', label: 'Code' },
          { key: 'medicineName', label: 'Medicine' },
          { key: 'category', label: 'Category' },
          { key: 'manufacturer', label: 'Manufacturer' },
          { key: 'batchCount', label: 'Batches', align: 'right' },
          { key: 'availableStock', label: 'Usable Stock', align: 'right' },
          { key: 'expiredStock', label: 'Expired Stock', align: 'right' },
          { key: 'minStockLevel', label: 'Min Level', align: 'right' },
          { key: 'stockStatus', label: 'Status' },
        ],
        rows,
        summary: [
          { label: 'Total Medicines', value: rows.length },
          {
            label: 'Total Usable Units',
            value: rows.reduce((s, r) => s + Number(r.availableStock), 0),
          },
          {
            label: 'Total Expired Units',
            value: rows.reduce((s, r) => s + Number(r.expiredStock), 0),
          },
        ],
      };
    }

    if (params.reportType === 'batch_wise') {
      const filtered = batches.filter((b) => filterBatchByDate(b, 'purchaseDate'));
      return {
        reportType: 'batch_wise',
        title: 'Batch-Wise Inventory Report',
        generatedAt,
        generatedBy: params.generatedBy,
        warningDays,
        dateFrom,
        dateTo,
        columns: [
          { key: 'batchNumber', label: 'Batch No.' },
          { key: 'medicineName', label: 'Medicine' },
          { key: 'category', label: 'Category' },
          { key: 'supplierName', label: 'Supplier' },
          { key: 'purchaseDate', label: 'Purchase Date' },
          { key: 'expiryDate', label: 'Expiry Date' },
          { key: 'quantity', label: 'Quantity', align: 'right' },
          { key: 'expiryStatus', label: 'Expiry Status' },
        ],
        rows: filtered.map((b) => ({
          batchNumber: b.batchNumber,
          medicineName: b.medicineName,
          category: b.category,
          supplierName: b.supplierName,
          purchaseDate: b.purchaseDate,
          expiryDate: b.expiryDate,
          quantity: b.quantity,
          expiryStatus: b.expiryStatus,
        })),
        summary: [
          { label: 'Total Batches', value: filtered.length },
          {
            label: 'Total Batch Units',
            value: filtered.reduce((s, b) => s + b.quantity, 0),
          },
        ],
      };
    }

    if (params.reportType === 'expired') {
      const filtered = batches
        .filter((b) => b.expiryStatus === 'Expired')
        .filter((b) => filterBatchByDate(b, 'expiryDate'));

      return {
        reportType: 'expired',
        title: 'Expired Medicine Batches Report',
        generatedAt,
        generatedBy: params.generatedBy,
        warningDays,
        dateFrom,
        dateTo,
        columns: [
          { key: 'medicineName', label: 'Medicine' },
          { key: 'batchNumber', label: 'Batch No.' },
          { key: 'supplierName', label: 'Supplier' },
          { key: 'expiryDate', label: 'Expired On' },
          { key: 'daysOverdue', label: 'Days Overdue', align: 'right' },
          { key: 'quantity', label: 'Remaining Units', align: 'right' },
        ],
        rows: filtered.map((b) => ({
          medicineName: b.medicineName,
          batchNumber: b.batchNumber,
          supplierName: b.supplierName,
          expiryDate: b.expiryDate,
          daysOverdue: Math.abs(b.daysRemaining),
          quantity: b.quantity,
        })),
        summary: [
          { label: 'Expired Batches', value: filtered.length },
          {
            label: 'Quarantined Units',
            value: filtered.reduce((s, b) => s + b.quantity, 0),
          },
        ],
      };
    }

    if (params.reportType === 'near_expiry') {
      const filtered = batches
        .filter((b) => b.expiryStatus === 'Near Expiry')
        .filter((b) => filterBatchByDate(b, 'expiryDate'));

      return {
        reportType: 'near_expiry',
        title: `Near-Expiry Medicines Report (Within ${warningDays} Days)`,
        generatedAt,
        generatedBy: params.generatedBy,
        warningDays,
        dateFrom,
        dateTo,
        columns: [
          { key: 'medicineName', label: 'Medicine' },
          { key: 'batchNumber', label: 'Batch No.' },
          { key: 'supplierName', label: 'Supplier' },
          { key: 'expiryDate', label: 'Expiry Date' },
          { key: 'daysRemaining', label: 'Days Left', align: 'right' },
          { key: 'quantity', label: 'Available Units', align: 'right' },
        ],
        rows: filtered.map((b) => ({
          medicineName: b.medicineName,
          batchNumber: b.batchNumber,
          supplierName: b.supplierName,
          expiryDate: b.expiryDate,
          daysRemaining: b.daysRemaining,
          quantity: b.quantity,
        })),
        summary: [
          { label: 'Near-Expiry Batches', value: filtered.length },
          {
            label: 'At-Risk Units',
            value: filtered.reduce((s, b) => s + b.quantity, 0),
          },
        ],
      };
    }

    if (params.reportType === 'low_stock') {
      const lowMeds = allMedicines.filter(
        (m) => m.stockStatus === 'Low Stock' || m.stockStatus === 'Out of Stock',
      );
      return {
        reportType: 'low_stock',
        title: 'Low-Stock & Out-of-Stock Alert Report',
        generatedAt,
        generatedBy: params.generatedBy,
        warningDays,
        dateFrom,
        dateTo,
        columns: [
          { key: 'medicineCode', label: 'Code' },
          { key: 'medicineName', label: 'Medicine' },
          { key: 'category', label: 'Category' },
          { key: 'availableStock', label: 'Usable Stock', align: 'right' },
          { key: 'minStockLevel', label: 'Min Level', align: 'right' },
          { key: 'deficit', label: 'Deficit', align: 'right' },
          { key: 'stockStatus', label: 'Stock Status' },
        ],
        rows: lowMeds.map((m) => ({
          medicineCode: m.medicineCode,
          medicineName: m.medicineName,
          category: m.category,
          availableStock: m.availableStock,
          minStockLevel: m.minStockLevel,
          deficit: Math.max(0, m.minStockLevel - m.availableStock),
          stockStatus: m.stockStatus,
        })),
        summary: [
          { label: 'Medicines Below Minimum', value: lowMeds.length },
          {
            label: 'Out of Stock',
            value: lowMeds.filter((m) => m.stockStatus === 'Out of Stock').length,
          },
        ],
      };
    }

    // supplier_wise
    const filteredBatches = batches.filter((b) => filterBatchByDate(b, 'purchaseDate'));
    const supplierRows = allSuppliers.map((sup) => {
      const supBatches = filteredBatches.filter((b) => b.supplierId === sup.supplierId);
      const totalUnits = supBatches.reduce((s, b) => s + b.quantity, 0);
      const usableUnits = supBatches
        .filter((b) => b.expiryStatus !== 'Expired')
        .reduce((s, b) => s + b.quantity, 0);
      const expiredBatches = supBatches.filter(
        (b) => b.expiryStatus === 'Expired',
      ).length;

      return {
        supplierName: sup.supplierName,
        contactPerson: sup.contactPerson,
        phone: sup.phone,
        email: sup.email,
        batchCount: supBatches.length,
        usableUnits,
        totalUnits,
        expiredBatches,
      };
    });

    return {
      reportType: 'supplier_wise',
      title: 'Supplier-Wise Inventory Report',
      generatedAt,
      generatedBy: params.generatedBy,
      warningDays,
      dateFrom,
      dateTo,
      columns: [
        { key: 'supplierName', label: 'Supplier' },
        { key: 'contactPerson', label: 'Contact Person' },
        { key: 'phone', label: 'Phone' },
        { key: 'email', label: 'Email' },
        { key: 'batchCount', label: 'Batches Supplied', align: 'right' },
        { key: 'usableUnits', label: 'Usable Units', align: 'right' },
        { key: 'totalUnits', label: 'Total Units', align: 'right' },
        { key: 'expiredBatches', label: 'Expired Batches', align: 'right' },
      ],
      rows: supplierRows,
      summary: [
        { label: 'Active Suppliers', value: supplierRows.length },
        {
          label: 'Total Usable Supplied Units',
          value: supplierRows.reduce((s, r) => s + Number(r.usableUnits), 0),
        },
      ],
    };
  } catch (error) {
    console.error('generateReport failed:', error);
    throw new Error('Failed to generate inventory report.', { cause: error });
  }
}

export async function listUsers(): Promise<AppUser[]> {
  try {
    const rows = await db
      .select()
      .from(users)
      .orderBy(asc(users.createdAt), asc(users.userId));
    return rows.map((u) => ({
      userId: u.userId,
      uid: u.uid,
      fullName: u.fullName,
      email: u.email,
      role: u.role === 'Admin' ? 'Admin' : 'Staff',
      status: u.status === 'Inactive' ? 'Inactive' : 'Active',
      createdAt: u.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('listUsers failed:', error);
    throw new Error('Failed to load staff accounts.', { cause: error });
  }
}

export async function createOrInviteUser(input: {
  fullName: string;
  email: string;
  role: 'Admin' | 'Staff';
}): Promise<AppUser> {
  try {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await db
      .select()
      .from(users)
      .where(or(eq(users.email, normalizedEmail)))
      .limit(1);
    if (existing.length > 0) {
      throw new ApiError(409, `A user with email "${normalizedEmail}" already exists.`);
    }

    const inserted = await db
      .insert(users)
      .values({
        fullName: input.fullName.trim(),
        email: normalizedEmail,
        role: input.role,
        status: 'Active',
      })
      .returning();

    const u = inserted[0];
    return {
      userId: u.userId,
      uid: u.uid,
      fullName: u.fullName,
      email: u.email,
      role: u.role === 'Admin' ? 'Admin' : 'Staff',
      status: u.status === 'Inactive' ? 'Inactive' : 'Active',
      createdAt: u.createdAt.toISOString(),
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('createOrInviteUser failed:', error);
    throw new Error('Failed to create staff account.', { cause: error });
  }
}

export async function updateUserAccount(
  targetUserId: number,
  actorUserId: number,
  input: {
    fullName?: string;
    role?: 'Admin' | 'Staff';
    status?: 'Active' | 'Inactive';
  },
): Promise<AppUser> {
  try {
    if (targetUserId === actorUserId && input.status === 'Inactive') {
      throw new ApiError(400, 'You cannot deactivate your own active Admin account.');
    }
    if (targetUserId === actorUserId && input.role === 'Staff') {
      throw new ApiError(400, 'You cannot demote your own active Admin account.');
    }

    const updated = await db
      .update(users)
      .set({
        ...(input.fullName ? { fullName: input.fullName.trim() } : {}),
        ...(input.role ? { role: input.role } : {}),
        ...(input.status ? { status: input.status } : {}),
      })
      .where(eq(users.userId, targetUserId))
      .returning();

    if (updated.length === 0) {
      throw new ApiError(404, 'User account not found.');
    }

    const u = updated[0];
    return {
      userId: u.userId,
      uid: u.uid,
      fullName: u.fullName,
      email: u.email,
      role: u.role === 'Admin' ? 'Admin' : 'Staff',
      status: u.status === 'Inactive' ? 'Inactive' : 'Active',
      createdAt: u.createdAt.toISOString(),
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('updateUserAccount failed:', error);
    throw new Error('Failed to update user account.', { cause: error });
  }
}
