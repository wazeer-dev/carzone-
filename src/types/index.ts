// Modular role constants - STAFF is reserved for future Staff Panel expansion
export const ROLES = {
  ADMIN: "ADMIN",
  ACCOUNTANT: "ACCOUNTANT",
  // Future role: STAFF: "STAFF",
} as const;

export type UserRole = (typeof ROLES)[keyof typeof ROLES];
export type FutureRole = UserRole | "STAFF";

export const WORK_STATUSES = ["PENDING", "IN_PROGRESS", "COMPLETED"] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

export const WORK_PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;
export type WorkPriority = (typeof WORK_PRIORITIES)[number];

export const GST_RATES = [5, 12, 18, 28] as const;
export type GstRate = (typeof GST_RATES)[number];

export const PRODUCT_CATEGORIES = [
  "Audio & Infotainment",
  "Lighting & Fog Lamps",
  "Seat Covers & Upholstery",
  "Floor Mats & Boot Mats",
  "Detailing & Care",
  "Dashcam & Security",
  "Exterior Styling",
  "Interior Accessories",
  "Horns & Electricals",
] as const;

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Electricity",
  "Staff Salary",
  "Tea & Misc",
  "Tool Purchase",
  "Stock Purchase",
  "Marketing",
  "Shop Maintenance",
  "Other",
] as const;

export const PAYMENT_MODES = ["CASH", "UPI", "BANK_TRANSFER", "CREDIT"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const PAYMENT_STATUSES = ["PAID", "PARTIAL", "UNPAID"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const TAX_TYPES = ["INTRA_STATE", "INTER_STATE"] as const;
export type TaxType = (typeof TAX_TYPES)[number];

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export type DeadlineAlertLevel = "ON_TIME" | "DUE_SOON" | "OVERDUE" | "COMPLETED";

export interface DeadlineAlertInfo {
  level: DeadlineAlertLevel;
  label: string;
  minutesRemaining: number;
  isOverdue: boolean;
}

