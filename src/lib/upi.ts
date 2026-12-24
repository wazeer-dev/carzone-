export const DEFAULT_UPI_ID = "carzonepro@okaxis";
export const DEFAULT_PAYEE_NAME = "CarZone Auto Accessories";

const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

export function isValidUpiId(upiId: string): boolean {
  return UPI_ID_REGEX.test(upiId.trim());
}

export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  transactionRef?: string;
  note?: string;
}): string {
  const pa = params.upiId.trim();
  const pn = encodeURIComponent(params.payeeName.trim() || DEFAULT_PAYEE_NAME);
  const query: string[] = [`pa=${pa}`, `pn=${pn}`, "cu=INR"];

  if (Number.isFinite(params.amount) && params.amount > 0) {
    query.push(`am=${params.amount.toFixed(2)}`);
  }
  if (params.transactionRef?.trim()) {
    query.push(`tr=${encodeURIComponent(params.transactionRef.trim().slice(0, 35))}`);
  }
  if (params.note?.trim()) {
    query.push(`tn=${encodeURIComponent(params.note.trim().slice(0, 80))}`);
  }

  return `upi://pay?${query.join("&")}`;
}
