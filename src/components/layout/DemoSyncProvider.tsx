"use client";

import React, { useEffect } from "react";

export const DEMO_DB_STORAGE_KEY = "carzone_demo_db_v1";
export const LAST_PANEL_COOKIE = "carzone_last_panel";

export interface StoredDemoUser {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "ACCOUNTANT";
  isActive: boolean;
}

const BYPASS_PREFIXES = [
  "/api/demo/dispatch",
  "/api/health",
  "/api/auth/logout",
  "/api/admin/inventory/template",
];

function shouldInterceptApiPath(pathname: string): boolean {
  if (!pathname.startsWith("/api/")) return false;
  return !BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function getStoredDemoSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(DEMO_DB_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveStoredDemoSnapshot(snapshot: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEMO_DB_STORAGE_KEY, snapshot);
  } catch {
    // Ignore storage quota or restricted private-browsing errors
  }
}

export function hasStoredDemoData(): boolean {
  return Boolean(getStoredDemoSnapshot());
}

export function resetDemoData(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEMO_DB_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getStoredDemoUsers(): StoredDemoUser[] {
  const raw = getStoredDemoSnapshot();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as {
      collections?: { users?: Record<string, Record<string, unknown>> };
    };
    const usersObj = parsed?.collections?.users;
    if (!usersObj) return [];
    const list: StoredDemoUser[] = [];
    for (const [id, data] of Object.entries(usersObj)) {
      if (!data || data.isActive === false) continue;
      const role = data.role === "ADMIN" ? "ADMIN" : data.role === "ACCOUNTANT" ? "ACCOUNTANT" : null;
      if (!role) continue;
      list.push({
        id,
        name: String(data.name || ""),
        email: String(data.email || ""),
        role,
        isActive: true,
      });
    }
    return list;
  } catch {
    return [];
  }
}

export function getLastPanelCookie(): "admin" | "accounts" | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)carzone_last_panel=(admin|accounts)(?:;|$)/);
  return match ? (match[1] as "admin" | "accounts") : null;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface PatchState {
  originalFetch: typeof window.fetch;
  mutationQueue: Promise<void>;
}

const PATCH_KEY = "__carzoneDemoFetchPatch__";

function installDemoFetchInterceptor(): void {
  if (typeof window === "undefined") return;
  const win = window as unknown as Record<string, PatchState | undefined>;
  if (win[PATCH_KEY]) return;

  const originalFetch = window.fetch.bind(window);
  const state: PatchState = {
    originalFetch,
    mutationQueue: Promise.resolve(),
  };
  win[PATCH_KEY] = state;

  window.fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl, window.location.origin);
    } catch {
      return originalFetch(input, init);
    }

    if (
      parsedUrl.origin !== window.location.origin ||
      !shouldInterceptApiPath(parsedUrl.pathname)
    ) {
      return originalFetch(input, init);
    }

    const method = (
      init?.method ||
      (input instanceof Request ? input.method : "GET")
    ).toUpperCase();

    const executeDispatch = async (): Promise<Response> => {
      const headersObj: Record<string, string> = {};
      const mergedHeaders = new Headers(
        input instanceof Request ? input.headers : undefined
      );
      if (init?.headers) {
        new Headers(init.headers).forEach((v, k) => mergedHeaders.set(k, v));
      }
      mergedHeaders.forEach((v, k) => {
        headersObj[k] = v;
      });

      let bodyText: string | null = null;
      const formFields: Array<[string, string]> = [];
      const formFiles: Array<{
        field: string;
        name: string;
        type: string;
        base64: string;
      }> = [];

      const rawBody = init?.body;
      if (method !== "GET" && method !== "HEAD") {
        if (rawBody instanceof FormData) {
          for (const [k, v] of rawBody.entries()) {
            if (typeof v === "string") {
              formFields.push([k, v]);
            } else {
              const buf = new Uint8Array(await v.arrayBuffer());
              formFiles.push({
                field: k,
                name: v.name || "upload.xlsx",
                type: v.type || "application/octet-stream",
                base64: bytesToBase64(buf),
              });
            }
          }
        } else if (typeof rawBody === "string") {
          bodyText = rawBody;
        } else if (rawBody !== undefined && rawBody !== null) {
          // Fallback for URLSearchParams or Blob bodies
          bodyText = await new Response(rawBody).text();
        } else if (input instanceof Request) {
          bodyText = await input.clone().text();
        }
      }

      const dispatchRes = await originalFetch("/api/demo/dispatch", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method,
          url: `${parsedUrl.pathname}${parsedUrl.search}`,
          headers: headersObj,
          bodyText,
          formFields: formFields.length > 0 ? formFields : undefined,
          formFiles: formFiles.length > 0 ? formFiles : undefined,
          dbSnapshot: getStoredDemoSnapshot(),
        }),
      });

      if (!dispatchRes.ok) {
        return dispatchRes;
      }

      const envelope = (await dispatchRes.json()) as {
        status: number;
        headers: Record<string, string>;
        bodyBase64: string;
        dbSnapshot?: string;
      };

      if (envelope.dbSnapshot) {
        saveStoredDemoSnapshot(envelope.dbSnapshot);
      }

      const bytes = base64ToBytes(envelope.bodyBase64 || "");
      return new Response(bytes, {
        status: envelope.status,
        headers: new Headers(envelope.headers || {}),
      });
    };

    if (method === "GET" || method === "HEAD") {
      // Wait for any in-flight mutation to save to localStorage first
      await state.mutationQueue;
      return executeDispatch();
    }

    // Serialize mutations so rapid writes don't overwrite each other's snapshot
    const resultPromise = state.mutationQueue.then(executeDispatch, executeDispatch);
    state.mutationQueue = resultPromise.then(
      () => undefined,
      () => undefined
    );
    return resultPromise;
  };
}

export function DemoSyncProvider({
  demoMode,
  children,
}: {
  demoMode: boolean;
  children: React.ReactNode;
}) {
  if (demoMode && typeof window !== "undefined") {
    installDemoFetchInterceptor();
  }

  useEffect(() => {
    if (demoMode) {
      installDemoFetchInterceptor();
    }
  }, [demoMode]);

  return <>{children}</>;
}
