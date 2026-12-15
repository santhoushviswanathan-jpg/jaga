export type UserRole = 'Admin' | 'Staff';
export type UserStatus = 'Active' | 'Inactive';
export type ExpiryStatus = 'Expired' | 'Near Expiry' | 'Normal';
export type StockStatus = 'Out of Stock' | 'Low Stock' | 'In Stock';
export type TransactionType = 'IN' | 'OUT' | 'ADJUST';

export interface AppUser {
  userId: number;
  uid: string | null;
  fullName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
}

export interface Supplier {
  supplierId: number;
  supplierName: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  createdAt: string;
  batchCount?: number;
}

export interface Medicine {
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  category: string;
  description: string;
  manufacturer: string;
  minStockLevel: number;
  createdAt: string;
  updatedAt: string;
  availableStock: number;
  expiredStock: number;
  totalStock: number;
  batchCount: number;
  stockStatus: StockStatus;
}

export interface MedicineBatch {
  batchId: number;
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  category: string;
  supplierId: number;
  supplierName: string;
  batchNumber: string;
  quantity: number;
  purchaseDate: string;
  expiryDate: string;
  expiryStatus: ExpiryStatus;
  daysRemaining: number;
  createdAt: string;
  updatedAt: string;
}

export interface StockTransaction {
  transactionId: number;
  batchId: number;
  batchNumber: string;
  medicineId: number;
  medicineName: string;
  medicineCode: string;
  transactionType: TransactionType;
  quantity: number;
  transactionDate: string;
  userId: number;
  userName: string;
  remarks: string;
}

export interface DashboardData {
  warningDays: number;
  summary: {
    totalMedicines: number;
    totalBatches: number;
    totalAvailableStock: number;
    expiredBatchCount: number;
    nearExpiryBatchCount: number;
    lowStockMedicineCount: number;
    outOfStockMedicineCount: number;
  };
  recentMedicines: Medicine[];
  recentTransactions: StockTransaction[];
  nearExpiryAlerts: MedicineBatch[];
  expiredAlerts: MedicineBatch[];
  lowStockAlerts: Medicine[];
  categoryBreakdown: Array<{
    category: string;
    availableStock: number;
    medicineCount: number;
  }>;
}

export type ReportType =
  | 'total_inventory'
  | 'batch_wise'
  | 'expired'
  | 'near_expiry'
  | 'low_stock'
  | 'supplier_wise';

export interface ReportResponse {
  reportType: ReportType;
  title: string;
  generatedAt: string;
  generatedBy: string;
  warningDays: number;
  dateFrom: string | null;
  dateTo: string | null;
  columns: Array<{ key: string; label: string; align?: 'left' | 'right' }>;
  rows: Array<Record<string, string | number>>;
  summary: Array<{ label: string; value: string | number }>;
}
