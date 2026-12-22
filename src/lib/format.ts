import type { DeadlineAlertInfo } from "@/types";

export function formatINR(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatCompactINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? "-" : "";
  if (abs >= 10000000) {
    return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
  }
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(2)} L`;
  }
  if (abs >= 1000) {
    return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  }
  return formatINR(safe, false);
}

export function formatDateTime(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "—";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function formatDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "—";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function toISTDateKey(dateInput: Date | string = new Date()): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function toDateTimeLocalValue(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  // Format in local browser/system time for datetime-local input
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function getDeadlineAlert(
  deadlineInput: string | Date,
  status: string,
  nowInput: Date = new Date()
): DeadlineAlertInfo {
  if (status === "COMPLETED") {
    return {
      level: "COMPLETED",
      label: "Completed",
      minutesRemaining: 0,
      isOverdue: false,
    };
  }

  const deadline = typeof deadlineInput === "string" ? new Date(deadlineInput) : deadlineInput;
  const diffMs = deadline.getTime() - nowInput.getTime();
  const minutesRemaining = Math.round(diffMs / 60000);

  if (diffMs < 0) {
    const absMins = Math.abs(minutesRemaining);
    const hrs = Math.floor(absMins / 60);
    const mins = absMins % 60;
    const durationText = hrs > 0 ? `${hrs}h ${mins}m` : `${Math.max(1, mins)}m`;
    return {
      level: "OVERDUE",
      label: `Overdue by ${durationText}`,
      minutesRemaining,
      isOverdue: true,
    };
  }

  if (minutesRemaining <= 120) {
    const hrs = Math.floor(minutesRemaining / 60);
    const mins = minutesRemaining % 60;
    const durationText = hrs > 0 ? `${hrs}h ${mins}m` : `${Math.max(1, mins)}m`;
    return {
      level: "DUE_SOON",
      label: `Due in ${durationText}`,
      minutesRemaining,
      isOverdue: false,
    };
  }

  const hrs = Math.floor(minutesRemaining / 60);
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  const durationText =
    days > 0 ? `${days}d ${remHrs}h` : `${hrs}h ${minutesRemaining % 60}m`;

  return {
    level: "ON_TIME",
    label: `On Time (${durationText} left)`,
    minutesRemaining,
    isOverdue: false,
  };
}

export function numberToIndianWords(num: number): string {
  const rounded = Math.round(num);
  if (rounded === 0) return "Rupees Zero Only";

  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];

  const twoDigits = (n: number): string => {
    if (n === 0) return "";
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? " " + ones[n % 10] : ""}`;
  };

  const threeDigits = (n: number): string => {
    if (n === 0) return "";
    const h = Math.floor(n / 100);
    const rem = n % 100;
    if (h > 0 && rem > 0) return `${ones[h]} Hundred ${twoDigits(rem)}`;
    if (h > 0) return `${ones[h]} Hundred`;
    return twoDigits(rem);
  };

  let n = Math.abs(rounded);
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  const hundred = n;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred > 0) parts.push(threeDigits(hundred));

  return `Rupees ${parts.join(" ")} Only`;
}

export function formatPaymentMode(mode: string): string {
  switch (mode) {
    case "CASH":
      return "Cash";
    case "UPI":
      return "UPI";
    case "BANK_TRANSFER":
      return "Bank Transfer";
    case "CREDIT":
      return "Credit / Udhaar";
    default:
      return mode;
  }
}

