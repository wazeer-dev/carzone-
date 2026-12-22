"use client";

import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { usePanelTheme } from "@/components/ui/ThemeContext";

export interface DataColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  align?: "left" | "right" | "center";
  className?: string;
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  data: T[];
  columns: DataColumn<T>[];
  keyExtractor: (row: T) => string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchFilter?: (row: T, query: string) => boolean;
  toolbarRight?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  searchPlaceholder = "Search records...",
  searchValue,
  onSearchChange,
  searchFilter,
  toolbarRight,
  emptyTitle = "No matching records",
  emptyDescription = "Try adjusting your search or filter criteria.",
  emptyAction,
}: DataTableProps<T>) {
  const isLight = usePanelTheme() === "light";
  const [internalSearch, setInternalSearch] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const query = searchValue !== undefined ? searchValue : internalSearch;
  const setQuery = onSearchChange ?? setInternalSearch;

  const handleSort = (col: DataColumn<T>) => {
    if (!col.sortable) return;
    if (sortKey === col.key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col.key);
      setSortDir("asc");
    }
  };

  const processed = useMemo(() => {
    let list = [...data];
    if (query.trim() && searchFilter) {
      const q = query.trim().toLowerCase();
      list = list.filter((row) => searchFilter(row, q));
    }

    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      if (col?.sortValue) {
        const extractor = col.sortValue;
        list.sort((a, b) => {
          const va = extractor(a);
          const vb = extractor(b);
          if (typeof va === "number" && typeof vb === "number") {
            return sortDir === "asc" ? va - vb : vb - va;
          }
          return sortDir === "asc"
            ? String(va).localeCompare(String(vb))
            : String(vb).localeCompare(String(va));
        });
      }
    }
    return list;
  }, [data, query, searchFilter, sortKey, sortDir, columns]);

  return (
    <div
      className={`overflow-hidden rounded-xl border ${
        isLight
          ? "border-slate-200 bg-white"
          : "border-slate-800/90 bg-[#0F1623]"
      }`}
    >
      {(searchFilter || onSearchChange || toolbarRight) && (
        <div
          className={`flex flex-col gap-3 border-b px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
            isLight ? "border-slate-200" : "border-slate-800/80"
          }`}
        >
          {(searchFilter || onSearchChange) && (
            <div className="relative w-full sm:max-w-xs">
              <Search
                className={`pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${
                  isLight ? "text-slate-400" : "text-slate-500"
                }`}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className={`h-9 w-full rounded-lg border pl-8 pr-3 text-xs focus:outline-none ${
                  isLight
                    ? "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-emerald-500"
                    : "border-slate-800 bg-[#090D16] text-slate-100 placeholder:text-slate-500 focus:border-slate-600"
                }`}
              />
            </div>
          )}
          {toolbarRight && (
            <div className="flex flex-wrap items-center gap-2">{toolbarRight}</div>
          )}
        </div>
      )}

      {processed.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <p
            className={`text-sm font-semibold ${
              isLight ? "text-slate-800" : "text-slate-200"
            }`}
          >
            {emptyTitle}
          </p>
          <p
            className={`mt-1 max-w-sm text-xs ${
              isLight ? "text-slate-500" : "text-slate-400"
            }`}
          >
            {emptyDescription}
          </p>
          {emptyAction && <div className="mt-4">{emptyAction}</div>}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr
                className={`border-b text-[11px] font-semibold uppercase tracking-wider ${
                  isLight
                    ? "border-slate-200 bg-slate-50 text-slate-500"
                    : "border-slate-800/80 bg-slate-900/60 text-slate-400"
                }`}
              >
                {columns.map((col) => {
                  const alignClass =
                    col.align === "right"
                      ? "text-right"
                      : col.align === "center"
                        ? "text-center"
                        : "text-left";
                  const isSorted = sortKey === col.key;
                  const ariaSort = col.sortable
                    ? isSorted
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                    : undefined;

                  return (
                    <th
                      key={col.key}
                      aria-sort={ariaSort}
                      className={`whitespace-nowrap px-4 py-3.5 ${alignClass} ${col.className ?? ""}`}
                    >
                      {col.sortable ? (
                        <button
                          type="button"
                          onClick={() => handleSort(col)}
                          className={`inline-flex items-center gap-1.5 transition-colors ${
                            isLight
                              ? "text-slate-500 hover:text-slate-900"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          <span>{col.header}</span>
                          {isSorted ? (
                            sortDir === "asc" ? (
                              <ArrowUp
                                className={`h-3.5 w-3.5 ${
                                  isLight ? "text-emerald-600" : "text-blue-400"
                                }`}
                              />
                            ) : (
                              <ArrowDown
                                className={`h-3.5 w-3.5 ${
                                  isLight ? "text-emerald-600" : "text-blue-400"
                                }`}
                              />
                            )
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody
              className={`divide-y ${
                isLight ? "divide-slate-100" : "divide-slate-800/60"
              }`}
            >
              {processed.map((row) => (
                <tr
                  key={keyExtractor(row)}
                  className={`transition-colors ${
                    isLight ? "hover:bg-slate-50/80" : "hover:bg-slate-800/35"
                  }`}
                >
                  {columns.map((col) => {
                    const alignClass =
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                          ? "text-center"
                          : "text-left";
                    return (
                      <td
                        key={col.key}
                        className={`px-4 py-3.5 align-middle ${alignClass} ${col.className ?? ""}`}
                      >
                        {col.render(row)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div
        className={`flex items-center justify-between border-t px-5 py-2.5 text-xs ${
          isLight
            ? "border-slate-200 bg-slate-50 text-slate-500"
            : "border-slate-800/80 bg-slate-900/40 text-slate-400"
        }`}
      >
        <span>
          Showing{" "}
          <strong className={isLight ? "text-slate-900" : "text-slate-200"}>
            {processed.length}
          </strong>{" "}
          {processed.length === 1 ? "record" : "records"}
        </span>
      </div>
    </div>
  );
}
