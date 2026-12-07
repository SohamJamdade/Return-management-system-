"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { REASONS, STATUSES, type ReturnReason, type ReturnStatus } from "@/lib/domain";
import {
  REASON_LABELS,
  RESOLUTION_LABELS,
  STATUS_DOT_STYLES,
  STATUS_LABELS,
  STATUS_STYLES,
} from "@/lib/ui-helpers";

interface ReturnRequestRow {
  id: string;
  reference_code: string;
  customer_name: string;
  customer_email: string;
  order_id: string;
  item_sku: string;
  item_name: string;
  quantity: number;
  reason: ReturnReason;
  status: ReturnStatus;
  resolution: "REFUND" | "REPLACEMENT" | "STORE_CREDIT" | null;
  refund_amount: string | null;
  created_at: string;
  note_count: number;
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export default function DeskPage() {
  const [requests, setRequests] = useState<ReturnRequestRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [reasonFilter, setReasonFilter] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [form, setForm] = useState({
    customer_name: "",
    customer_email: "",
    customer_phone: "",
    order_id: "",
    item_sku: "",
    item_name: "",
    quantity: 1,
    reason: "DAMAGED" as ReturnReason,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "10",
        sortBy,
        sortOrder,
      });
      if (debouncedSearch) params.set("q", debouncedSearch);
      if (statusFilter) params.set("status", statusFilter);
      if (reasonFilter) params.set("reason", reasonFilter);

      const res = await fetch(`/api/requests?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to load requests");
      }
      setRequests(json.data);
      setMeta(json.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortOrder, debouncedSearch, statusFilter, reasonFilter]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          customer_phone: form.customer_phone.trim() || null,
          quantity: Number(form.quantity),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCreateError(json?.error?.message || "Could not create return request.");
        return;
      }
      setShowCreate(false);
      setForm({
        customer_name: "",
        customer_email: "",
        customer_phone: "",
        order_id: "",
        item_sku: "",
        item_name: "",
        quantity: 1,
        reason: "DAMAGED",
      });
      setPage(1);
      fetchRequests();
    } catch {
      setCreateError("Network error while creating request.");
    } finally {
      setCreating(false);
    }
  }

  const hasActiveFilters = Boolean(debouncedSearch || statusFilter || reasonFilter);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">Returns Queue</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Showing <span className="font-medium text-zinc-200">{meta.total}</span> matching return{" "}
            {meta.total === 1 ? "request" : "requests"}
          </p>
        </div>

        <button
          onClick={() => {
            setCreateError(null);
            setShowCreate(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-[0.99]"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          Raise Request
        </button>
      </div>

      {/* Quick Status Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          onClick={() => {
            setStatusFilter("");
            setPage(1);
          }}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
            statusFilter === ""
              ? "bg-zinc-100 text-zinc-950 shadow-sm"
              : "border border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
          }`}
        >
          All Requests
        </button>
        {STATUSES.map((s) => {
          const active = statusFilter === s;
          return (
            <button
              key={s}
              onClick={() => {
                setStatusFilter(active ? "" : s);
                setPage(1);
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "bg-zinc-100 text-zinc-950 shadow-sm"
                  : "border border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT_STYLES[s]}`} />
              {STATUS_LABELS[s]}
            </button>
          );
        })}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative lg:col-span-5">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 103.5 10.5a7.5 7.5 0 0013.15 6.15z"
            />
          </svg>
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search reference, customer, or order ID..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder-zinc-500 transition focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        <div className="relative lg:col-span-3">
          <select
            value={reasonFilter}
            onChange={(e) => {
              setReasonFilter(e.target.value);
              setPage(1);
            }}
            className="w-full appearance-none rounded-lg border border-zinc-800 bg-zinc-950 py-2 pl-3 pr-9 text-sm text-zinc-200 transition focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="">All Reasons</option>
            {REASONS.map((r) => (
              <option key={r} value={r}>
                {REASON_LABELS[r]}
              </option>
            ))}
          </select>
          <svg
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </div>

        <div className="relative lg:col-span-4">
          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [col, ord] = e.target.value.split(":");
              setSortBy(col);
              setSortOrder(ord as "asc" | "desc");
              setPage(1);
            }}
            className="w-full appearance-none rounded-lg border border-zinc-800 bg-zinc-950 py-2 pl-3 pr-9 text-sm text-zinc-200 transition focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="created_at:desc">Sort: Newest first</option>
            <option value="created_at:asc">Sort: Oldest first</option>
            <option value="updated_at:desc">Sort: Recently updated</option>
            <option value="customer_name:asc">Sort: Customer A–Z</option>
            <option value="reference_code:desc">Sort: Reference Desc</option>
          </select>
          <svg
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          <span>{error}</span>
          <button
            onClick={fetchRequests}
            className="rounded-md border border-rose-500/30 px-2.5 py-1 text-xs font-medium text-rose-200 hover:bg-rose-900/40"
          >
            Retry
          </button>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="space-y-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4">
          {[...Array(5)].map((_, idx) => (
            <div key={idx} className="h-12 animate-pulse rounded-lg bg-zinc-800/40" />
          ))}
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 px-6 py-14 text-center">
          <p className="text-sm font-medium text-zinc-200">No matching return requests</p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-400">
            No requests match your current filters. Clear filters to view all requests or raise a new one.
          </p>
          {hasActiveFilters && (
            <button
              onClick={() => {
                setSearchInput("");
                setStatusFilter("");
                setReasonFilter("");
                setPage(1);
              }}
              className="mt-4 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-900/30 shadow-xl shadow-black/20 md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-800 bg-zinc-900/90 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-4 py-3.5">Reference</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Customer</th>
                    <th className="px-4 py-3.5">Order & Item</th>
                    <th className="px-4 py-3.5">Reason</th>
                    <th className="px-4 py-3.5">Resolution</th>
                    <th className="px-4 py-3.5 text-right">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {requests.map((r) => (
                    <tr key={r.id} className="group transition hover:bg-zinc-900/80">
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold">
                        <Link
                          href={`/requests/${r.id}`}
                          className="inline-flex items-center gap-1 text-emerald-400 transition group-hover:text-emerald-300"
                        >
                          {r.reference_code}
                          <span className="opacity-0 transition group-hover:opacity-100">→</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[r.status]}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT_STYLES[r.status]}`} />
                          {STATUS_LABELS[r.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-zinc-100">{r.customer_name}</div>
                        <div className="text-xs text-zinc-500">{r.customer_email}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-mono text-xs text-zinc-300">{r.order_id}</div>
                        <div className="text-xs text-zinc-400">
                          {r.item_name}{" "}
                          <span className="text-zinc-500">
                            ({r.item_sku}) × {r.quantity}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-zinc-300">{REASON_LABELS[r.reason]}</td>
                      <td className="px-4 py-3.5 text-xs tabular-nums text-zinc-300">
                        {r.resolution ? (
                          <span>
                            {RESOLUTION_LABELS[r.resolution]}
                            {r.refund_amount ? (
                              <span className="ml-1 font-medium text-emerald-400">
                                ₹{Number(r.refund_amount).toFixed(2)}
                              </span>
                            ) : (
                              ""
                            )}
                          </span>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs text-zinc-400">
                        {r.note_count > 0 ? (
                          <span className="rounded bg-zinc-800/80 px-2 py-0.5 text-zinc-300">
                            {r.note_count}
                          </span>
                        ) : (
                          <span className="text-zinc-600">0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List (375px+ friendly) */}
          <div className="space-y-3 md:hidden">
            {requests.map((r) => (
              <Link
                key={r.id}
                href={`/requests/${r.id}`}
                className="block rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4 transition active:bg-zinc-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-emerald-400">
                    {r.reference_code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${STATUS_STYLES[r.status]}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT_STYLES[r.status]}`} />
                    {STATUS_LABELS[r.status]}
                  </span>
                </div>
                <div className="mt-2.5 text-sm font-medium text-zinc-100">{r.customer_name}</div>
                <div className="mt-0.5 text-xs text-zinc-400">
                  <span className="font-mono text-zinc-300">{r.order_id}</span> · {r.item_name} ×{" "}
                  {r.quantity}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-zinc-800/70 pt-2.5 text-xs text-zinc-400">
                  <span>{REASON_LABELS[r.reason]}</span>
                  <span>
                    {r.note_count} note{r.note_count === 1 ? "" : "s"}
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between pt-1 text-xs text-zinc-400">
            <span>
              Page <strong className="font-medium text-zinc-200">{meta.page}</strong> of{" "}
              <strong className="font-medium text-zinc-200">{meta.totalPages}</strong>
            </span>
            <div className="flex gap-2">
              <button
                disabled={meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3.5 py-1.5 font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={meta.page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3.5 py-1.5 font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      {/* Raise Request Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-100">Raise Return Request</h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Reference code is generated automatically upon creation.
                </p>
              </div>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              >
                ✕
              </button>
            </div>

            {createError && (
              <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-950/50 p-3 text-xs text-rose-200">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreate} className="mt-4 space-y-3.5 text-sm">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Customer Name *
                  </label>
                  <input
                    required
                    placeholder="Aarav Sharma"
                    value={form.customer_name}
                    onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 placeholder-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Customer Email *
                  </label>
                  <input
                    required
                    type="email"
                    placeholder="aarav@example.com"
                    value={form.customer_email}
                    onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 placeholder-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Phone <span className="text-zinc-500">(optional)</span>
                  </label>
                  <input
                    placeholder="+91-98201-11001"
                    value={form.customer_phone}
                    onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 placeholder-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">Order ID *</label>
                  <input
                    required
                    placeholder="ORD-5040"
                    value={form.order_id}
                    onChange={(e) => setForm({ ...form, order_id: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-zinc-100 placeholder-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">Item SKU *</label>
                  <input
                    required
                    placeholder="SKU-ERGO-01"
                    value={form.item_sku}
                    onChange={(e) => setForm({ ...form, item_sku: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-zinc-100 placeholder-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">Item Name *</label>
                  <input
                    required
                    placeholder="ErgoSeat Pro Cushion"
                    value={form.item_name}
                    onChange={(e) => setForm({ ...form, item_name: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 placeholder-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Units to Return *
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Return Reason *
                  </label>
                  <select
                    value={form.reason}
                    onChange={(e) => setForm({ ...form, reason: e.target.value as ReturnReason })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
                  >
                    {REASONS.map((r) => (
                      <option key={r} value={r}>
                        {REASON_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-zinc-700 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 shadow-sm shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {creating ? "Creating..." : "Create Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}