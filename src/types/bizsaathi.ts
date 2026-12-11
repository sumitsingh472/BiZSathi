export interface StaffPermissions {
  customers: boolean;
  appointments: boolean;
  services: boolean;
  products: boolean;
  billing: boolean;
  expenses: boolean;
  reports: boolean;
}

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  preferredLanguage: 'en' | 'hi' | string;
  createdAt: string;
}

export interface BusinessProfile {
  id: number;
  name: string;
  category: string;
  tagline: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  currency: string;
  timezone: string;
  taxEnabled: boolean;
  taxLabel: string;
  taxRate: string;
  gstin: string | null;
  invoicePrefix: string;
  nextInvoiceNumber: number;
}

export interface MembershipInfo {
  id: number;
  role: 'ADMIN' | 'STAFF';
  jobTitle: string;
  permissions: StaffPermissions;
}

export interface CustomerRecord {
  id: number;
  customerCode: string;
  fullName: string;
  mobile: string;
  email: string | null;
  address: string | null;
  notes: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  registeredAt: string;
}

export interface ServiceRecord {
  id: number;
  name: string;
  category: string;
  description: string | null;
  price: string;
  durationMinutes: number;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface ProductRecord {
  id: number;
  name: string;
  sku: string;
  category: string;
  purchasePrice: string;
  sellingPrice: string;
  stockQuantity: number;
  lowStockThreshold: number;
  status: 'ACTIVE' | 'INACTIVE';
  isLowStock?: boolean;
}

export interface AppointmentRecord {
  id: number;
  bookingCode: string;
  customerId: number;
  serviceId: number;
  staffMemberId: number | null;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  price: string;
  status: 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
  notes: string | null;
  customerName: string;
  customerMobile: string;
  serviceName: string;
  serviceDuration: number;
  staffName: string;
}

export interface InvoiceRecord {
  id: number;
  invoiceNumber: string;
  customerId: number;
  customerName: string;
  customerMobile: string;
  customerEmail: string | null;
  customerAddress: string | null;
  issueDate: string;
  dueDate: string | null;
  subtotal: string;
  discountType: 'FLAT' | 'PERCENT';
  discountValue: string;
  discountAmount: string;
  taxRate: string;
  taxAmount: string;
  totalAmount: string;
  amountPaid: string;
  balanceDue: string;
  paymentStatus: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID';
  paymentMethod: 'CASH' | 'UPI' | 'CARD';
  notes: string | null;
  createdAt: string;
}

export interface InvoiceItemRecord {
  id: number;
  itemType: 'SERVICE' | 'PRODUCT';
  serviceId: number | null;
  productId: number | null;
  description: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface PaymentRecord {
  id: number;
  invoiceId: number;
  amount: string;
  paymentMethod: 'CASH' | 'UPI' | 'CARD';
  referenceNumber: string | null;
  paidAt: string;
  notes: string | null;
}

export interface ExpenseRecord {
  id: number;
  name: string;
  category: string;
  amount: string;
  expenseDate: string;
  paymentMethod: 'CASH' | 'UPI' | 'CARD';
  description: string | null;
}

export interface StaffMemberRecord {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: 'ADMIN' | 'STAFF';
  jobTitle: string;
  permissions: StaffPermissions;
  isActive: boolean;
  createdAt?: string;
}

export interface DashboardData {
  kpis: {
    totalRevenue: number;
    todayRevenue: number;
    totalCustomers: number;
    todayAppointmentsCount: number;
    pendingPayments: number;
    monthlyExpenses: number;
    totalExpenses: number;
    netProfitEstimate: number;
    monthlyNetProfit: number;
    profitFormulaNote: string;
  };
  monthlyComparison: {
    currentMonth: string;
    previousMonth: string;
    thisMonthRevenue: number;
    lastMonthRevenue: number;
    thisMonthExpenses: number;
    lastMonthExpenses: number;
    revenueGrowthPct: number;
  };
  revenueChart: Array<{
    monthKey: string;
    label: string;
    revenue: number;
    expenses: number;
  }>;
  recentTransactions: Array<{
    id: number;
    invoiceNumber: string;
    customerName: string;
    issueDate: string;
    totalAmount: number;
    amountPaid: number;
    balanceDue: number;
    paymentStatus: string;
    paymentMethod: string;
  }>;
  upcomingAppointments: Array<{
    id: number;
    bookingCode: string;
    appointmentDate: string;
    startTime: string;
    endTime: string;
    customerName: string;
    serviceName: string;
    status: string;
    price: string;
  }>;
  recentCustomers: Array<{
    id: number;
    customerCode: string;
    fullName: string;
    mobile: string;
    email: string | null;
    registeredAt: string;
  }>;
  lowStockProducts: Array<{
    id: number;
    name: string;
    sku: string;
    stockQuantity: number;
    lowStockThreshold: number;
  }>;
}

export interface ReportsData {
  range: { from: string; to: string };
  summary: {
    dailyRevenue: number;
    weeklyRevenue: number;
    monthlyRevenue: number;
    yearlyRevenue: number;
    rangeRevenue: number;
    totalExpenses: number;
    estimatedProfit: number;
    totalCustomers: number;
    totalInvoices: number;
    profitFormula: string;
  };
  monthlySeries: Array<{
    monthKey: string;
    label: string;
    revenue: number;
    expenses: number;
    profit: number;
    newCustomers: number;
  }>;
  bestSellingServices: Array<{
    name: string;
    count: number;
    revenue: number;
  }>;
  paymentStatus: {
    PAID: { count: number; amount: number };
    PARTIALLY_PAID: { count: number; amount: number };
    UNPAID: { count: number; amount: number };
  };
  paymentMethods: {
    CASH: number;
    UPI: number;
    CARD: number;
  };
  expenseCategories: Array<{
    category: string;
    amount: number;
  }>;
}

export type AppRoute =
  | 'landing'
  | 'login'
  | 'register'
  | 'forgot-password'
  | 'dashboard'
  | 'customers'
  | 'appointments'
  | 'services'
  | 'products'
  | 'billing'
  | 'expenses'
  | 'reports'
  | 'staff'
  | 'settings'
  | 'profile';
