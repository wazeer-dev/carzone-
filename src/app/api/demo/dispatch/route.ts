import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/firebase-admin";
import {
  deserializeDemoFirestore,
  runWithDemoFirestore,
} from "@/lib/demo-firestore";

import * as authDemo from "@/app/api/auth/demo/route";
import * as authLogin from "@/app/api/auth/login/route";
import * as authMe from "@/app/api/auth/me/route";
import * as searchRoute from "@/app/api/search/route";
import * as adminDashboard from "@/app/api/admin/dashboard/route";
import * as adminWorks from "@/app/api/admin/works/route";
import * as adminWorkById from "@/app/api/admin/works/[id]/route";
import * as adminInventory from "@/app/api/admin/inventory/route";
import * as adminInventoryById from "@/app/api/admin/inventory/[id]/route";
import * as adminInventoryBulk from "@/app/api/admin/inventory/bulk/route";
import * as adminUsers from "@/app/api/admin/users/route";
import * as adminUserById from "@/app/api/admin/users/[id]/route";
import * as accountsDashboard from "@/app/api/accounts/dashboard/route";
import * as accountsProducts from "@/app/api/accounts/products/route";
import * as accountsProductById from "@/app/api/accounts/products/[id]/route";
import * as accountsInvoices from "@/app/api/accounts/invoices/route";
import * as accountsInvoiceById from "@/app/api/accounts/invoices/[id]/route";
import * as accountsExpenses from "@/app/api/accounts/expenses/route";
import * as accountsExpenseById from "@/app/api/accounts/expenses/[id]/route";
import * as accountsLedgers from "@/app/api/accounts/ledgers/route";
import * as accountsReconciliation from "@/app/api/accounts/ledgers/reconciliation/route";
import * as accountsReports from "@/app/api/accounts/reports/[type]/route";
import * as accountsSettings from "@/app/api/accounts/settings/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SNAPSHOT_CHARS = 4 * 1024 * 1024;

interface SerializedFile {
  field: string;
  name: string;
  type: string;
  base64: string;
}

interface DispatchPayload {
  method?: string;
  url?: string;
  headers?: Record<string, string>;
  bodyText?: string | null;
  formFields?: Array<[string, string]>;
  formFiles?: SerializedFile[];
  dbSnapshot?: string | null;
}

async function invokeHandler(
  method: string,
  pathname: string,
  req: Request
): Promise<Response | null> {
  const m = method.toUpperCase();

  if (pathname === "/api/auth/demo" && m === "POST") return authDemo.POST(req);
  if (pathname === "/api/auth/login" && m === "POST") return authLogin.POST(req);
  if (pathname === "/api/auth/me" && m === "GET") return authMe.GET();
  if (pathname === "/api/search" && m === "GET") return searchRoute.GET(req);

  if (pathname === "/api/admin/dashboard" && m === "GET") return adminDashboard.GET();
  if (pathname === "/api/admin/works") {
    if (m === "GET") return adminWorks.GET(req);
    if (m === "POST") return adminWorks.POST(req);
  }
  const workMatch = pathname.match(/^\/api\/admin\/works\/([^/]+)$/);
  if (workMatch) {
    const context = { params: Promise.resolve({ id: decodeURIComponent(workMatch[1]) }) };
    if (m === "PATCH") return adminWorkById.PATCH(req, context);
    if (m === "DELETE") return adminWorkById.DELETE(req, context);
  }

  if (pathname === "/api/admin/inventory") {
    if (m === "GET") return adminInventory.GET(req);
    if (m === "POST") return adminInventory.POST(req);
  }
  if (pathname === "/api/admin/inventory/bulk" && m === "POST") {
    return adminInventoryBulk.POST(req);
  }
  const invItemMatch = pathname.match(/^\/api\/admin\/inventory\/([^/]+)$/);
  if (invItemMatch) {
    const context = { params: Promise.resolve({ id: decodeURIComponent(invItemMatch[1]) }) };
    if (m === "PATCH") return adminInventoryById.PATCH(req, context);
    if (m === "DELETE") return adminInventoryById.DELETE(req, context);
  }

  if (pathname === "/api/admin/users") {
    if (m === "GET") return adminUsers.GET();
    if (m === "POST") return adminUsers.POST(req);
  }
  const userMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (userMatch && m === "PATCH") {
    const context = { params: Promise.resolve({ id: decodeURIComponent(userMatch[1]) }) };
    return adminUserById.PATCH(req, context);
  }

  if (pathname === "/api/accounts/dashboard" && m === "GET") return accountsDashboard.GET();
  if (pathname === "/api/accounts/products") {
    if (m === "GET") return accountsProducts.GET();
    if (m === "POST") return accountsProducts.POST(req);
  }
  const prodMatch = pathname.match(/^\/api\/accounts\/products\/([^/]+)$/);
  if (prodMatch && m === "PATCH") {
    const context = { params: Promise.resolve({ id: decodeURIComponent(prodMatch[1]) }) };
    return accountsProductById.PATCH(req, context);
  }

  if (pathname === "/api/accounts/invoices") {
    if (m === "GET") return accountsInvoices.GET(req);
    if (m === "POST") return accountsInvoices.POST(req);
  }
  const invoiceMatch = pathname.match(/^\/api\/accounts\/invoices\/([^/]+)$/);
  if (invoiceMatch) {
    const context = { params: Promise.resolve({ id: decodeURIComponent(invoiceMatch[1]) }) };
    if (m === "GET") return accountsInvoiceById.GET(req, context);
    if (m === "PATCH") return accountsInvoiceById.PATCH(req, context);
  }

  if (pathname === "/api/accounts/expenses") {
    if (m === "GET") return accountsExpenses.GET(req);
    if (m === "POST") return accountsExpenses.POST(req);
  }
  const expenseMatch = pathname.match(/^\/api\/accounts\/expenses\/([^/]+)$/);
  if (expenseMatch && m === "DELETE") {
    const context = { params: Promise.resolve({ id: decodeURIComponent(expenseMatch[1]) }) };
    return accountsExpenseById.DELETE(req, context);
  }

  if (pathname === "/api/accounts/ledgers") {
    if (m === "GET") return accountsLedgers.GET(req);
    if (m === "POST") return accountsLedgers.POST(req);
  }
  if (pathname === "/api/accounts/ledgers/reconciliation" && m === "POST") {
    return accountsReconciliation.POST(req);
  }

  const reportMatch = pathname.match(/^\/api\/accounts\/reports\/([^/]+)$/);
  if (reportMatch && m === "GET") {
    const context = { params: Promise.resolve({ type: decodeURIComponent(reportMatch[1]) }) };
    return accountsReports.GET(req, context);
  }

  if (pathname === "/api/accounts/settings") {
    if (m === "GET") return accountsSettings.GET();
    if (m === "PATCH") return accountsSettings.PATCH(req);
  }

  return null;
}

export async function POST(request: Request) {
  if (!isDemoMode()) {
    return NextResponse.json(
      { error: "Demo dispatch is disabled when Firebase is configured." },
      { status: 403 }
    );
  }

  let payload: DispatchPayload;
  try {
    payload = (await request.json()) as DispatchPayload;
  } catch {
    return NextResponse.json({ error: "Invalid dispatch payload." }, { status: 400 });
  }

  const method = String(payload.method || "GET").toUpperCase();
  const rawUrl = String(payload.url || "");
  if (!rawUrl.startsWith("/api/")) {
    return NextResponse.json({ error: "Unsupported path." }, { status: 400 });
  }

  if (payload.dbSnapshot && payload.dbSnapshot.length > MAX_SNAPSHOT_CHARS) {
    return NextResponse.json(
      { error: "Demo database snapshot exceeds 4 MB limit. Reset demo data to continue." },
      { status: 413 }
    );
  }

  const origin = new URL(request.url).origin;
  const targetUrl = new URL(rawUrl, origin);

  const innerHeaders = new Headers();
  if (payload.headers && typeof payload.headers === "object") {
    for (const [k, v] of Object.entries(payload.headers)) {
      const lower = k.toLowerCase();
      if (lower === "host" || lower === "content-length") continue;
      if (typeof v === "string") innerHeaders.set(k, v);
    }
  }

  const cookieHeader = request.headers.get("cookie");
  if (cookieHeader) innerHeaders.set("cookie", cookieHeader);
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) innerHeaders.set("x-forwarded-proto", forwardedProto);

  let innerBody: BodyInit | undefined;
  if (method !== "GET" && method !== "HEAD") {
    if (
      (Array.isArray(payload.formFields) && payload.formFields.length > 0) ||
      (Array.isArray(payload.formFiles) && payload.formFiles.length > 0)
    ) {
      innerHeaders.delete("content-type");
      const formData = new FormData();
      for (const [key, value] of payload.formFields ?? []) {
        formData.append(key, value);
      }
      for (const f of payload.formFiles ?? []) {
        const bytes = Buffer.from(f.base64, "base64");
        formData.append(
          f.field,
          new File([bytes], f.name || "upload.xlsx", {
            type: f.type || "application/octet-stream",
          })
        );
      }
      innerBody = formData;
    } else if (typeof payload.bodyText === "string") {
      innerBody = payload.bodyText;
    }
  }

  const innerReq = new Request(targetUrl.toString(), {
    method,
    headers: innerHeaders,
    body: innerBody,
  });

  const demoDb = deserializeDemoFirestore(payload.dbSnapshot);
  const innerRes = await runWithDemoFirestore(demoDb, () =>
    invokeHandler(method, targetUrl.pathname, innerReq)
  );

  if (!innerRes) {
    return NextResponse.json(
      { error: `Demo route not found: ${method} ${targetUrl.pathname}` },
      { status: 404 }
    );
  }

  const outHeaders: Record<string, string> = {};
  const setCookies: string[] = [];
  if (typeof innerRes.headers.getSetCookie === "function") {
    setCookies.push(...innerRes.headers.getSetCookie());
  }
  innerRes.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower === "set-cookie" || lower === "content-length" || lower === "content-encoding") {
      return;
    }
    outHeaders[key] = value;
  });

  const bodyBytes = Buffer.from(await innerRes.arrayBuffer());
  const nextSnapshot = demoDb.exportSnapshot();

  const outer = NextResponse.json({
    status: innerRes.status,
    headers: outHeaders,
    bodyBase64: bodyBytes.toString("base64"),
    dbSnapshot: nextSnapshot,
  });

  for (const cookieStr of setCookies) {
    outer.headers.append("set-cookie", cookieStr);
  }

  return outer;
}
