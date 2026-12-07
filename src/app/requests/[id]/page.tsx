"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  canEditDetails,
  canRemoveRequest,
  getAllowedTransitions,
  REASONS,
  RESOLUTIONS,
  type ResolutionType,
  type ReturnReason,
  type ReturnStatus,
} from "@/lib/domain";
import {
  REASON_LABELS,
  RESOLUTION_LABELS,
  STATUS_DOT_STYLES,
  STATUS_LABELS,
  STATUS_STYLES,
} from "@/lib/ui-helpers";

interface RequestNote {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
}

interface ReturnRequestDetail {
  id: string;
  reference_code: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  order_id: string;
  item_sku: string;
  item_name: string;
  quantity: number;
  reason: ReturnReason;
  status: ReturnStatus;
  resolution: ResolutionType | null;
  refund_amount: string | null;
  created_at: string;
  updated_at: string;
  notes: RequestNote[];
}

const LIFECYCLE_STEPS: ReturnStatus[] = ["OPEN", "IN_REVIEW", "APPROVED", "COMPLETED"];

function RequestDetailContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [reqData, setReqData] = useState<ReturnRequestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    customer_name: "",
    customer_email: "",
    customer_phone: "",
    order_id: "",
    item_sku: "",
    item_name: "",
    quantity: 1,
    reason: "DAMAGED" as ReturnReason,
  });

  const [resolution, setResolution] = useState<ResolutionType>("REFUND");
  const [refundAmount, setRefundAmount] = useState("");

  const [noteAuthor, setNoteAuthor] = useState("Support Agent");
  const [noteBody, setNoteBody] = useState("");

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setPageError(null);
    try {
      const res = await fetch(`/api/requests/${id}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to load return request");
      }
      setReqData(json.data);
      setEditForm({
        customer_name: json.data.customer_name,
        customer_email: json.data.customer_email,
        customer_phone: json.data.customer_phone || "",
        order_id: json.data.order_id,
        item_sku: json.data.item_sku,
        item_name: json.data.item_name,
        quantity: json.data.quantity,
        reason: json.data.reason,
      });
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Error loading request");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  async function handleTransition(toStatus: ReturnStatus) {
    setBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const payload: Record<string, unknown> = { to_status: toStatus };
      if (toStatus === "APPROVED") {
        payload.resolution = resolution;
        if (resolution === "REFUND") {
          payload.refund_amount = Number(refundAmount);
        }
      }

      const res = await fetch(`/api/requests/${id}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        const issueMsg =
          json?.error?.details?.issues
            ? Object.values(json.error.details.issues).flat().join(" ")
            : "";
        setActionError(issueMsg || json?.error?.message || "Transition refused by server.");
        return;
      }
      setActionSuccess(`Moved status to ${STATUS_LABELS[toStatus]}.`);
      await loadDetail();
    } catch {
      setActionError("Network error while updating status.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...editForm,
          customer_phone: editForm.customer_phone.trim() || null,
          quantity: Number(editForm.quantity),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json?.error?.message || "Update refused by server.");
        return;
      }
      setEditing(false);
      setActionSuccess("Request details updated.");
      await loadDetail();
    } catch {
      setActionError("Network error while updating details.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    if (!confirm("Take this request off the desk? It will remain archived in the database.")) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/requests/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json?.error?.message || "Removal refused by server.");
        setBusy(false);
        return;
      }
      router.push("/");
    } catch {
      setActionError("Network error while removing request.");
      setBusy(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteBody.trim()) return;
    setBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/requests/${id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author_name: noteAuthor, body: noteBody }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json?.error?.message || "Failed to add note.");
        return;
      }
      setNoteBody("");
      setActionSuccess("Note added.");
      await loadDetail();
    } catch {
      setActionError("Network error while adding note.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-48 animate-pulse rounded-lg bg-zinc-900" />
        <div className="h-64 animate-pulse rounded-xl bg-zinc-900/60" />
      </div>
    );
  }

  if (pageError || !reqData) {
    return (
      <div className="space-y-4">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-emerald-400 hover:underline">
          ← Back to Queue
        </Link>
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/50 p-4 text-sm text-rose-200">
          {pageError || "Request not found."}
        </div>
      </div>
    );
  }

  const allowedNext = getAllowedTransitions(reqData.status);
  const editable = canEditDetails(reqData.status);
  const removable = canRemoveRequest(reqData.status);
  const currentStepIdx = LIFECYCLE_STEPS.indexOf(reqData.status);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 transition hover:text-zinc-200"
          >
            ← Back to Returns Queue
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold tracking-tight text-zinc-50">
              {reqData.reference_code}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${STATUS_STYLES[reqData.status]}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT_STYLES[reqData.status]}`} />
              {STATUS_LABELS[reqData.status]}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {editable && !editing && (
            <button
              onClick={() => setEditing(true)}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
            >
              Edit Details
            </button>
          )}
          {removable && (
            <button
              disabled={busy}
              onClick={handleRemove}
              className="rounded-lg border border-rose-500/30 bg-rose-950/40 px-3.5 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-900/50 disabled:opacity-50"
            >
              Remove from Desk
            </button>
          )}
        </div>
      </div>

      {/* Lifecycle Stepper */}
      <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3.5">
        {reqData.status === "REJECTED" ? (
          <div className="flex items-center gap-2 text-xs text-rose-300">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            <span>
              Request was <strong>Rejected</strong> after review (terminal state).
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {LIFECYCLE_STEPS.map((step, idx) => {
              const completed = idx <= currentStepIdx;
              const isCurrent = idx === currentStepIdx;
              return (
                <div
                  key={step}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                    isCurrent
                      ? "border-emerald-500/40 bg-emerald-500/10 font-semibold text-emerald-300"
                      : completed
                        ? "border-zinc-800 bg-zinc-900/80 text-zinc-300"
                        : "border-zinc-800/50 bg-zinc-950/40 text-zinc-600"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${
                      completed
                        ? "bg-emerald-500 text-zinc-950 font-bold"
                        : "border border-zinc-700 text-zinc-500"
                    }`}
                  >
                    {completed ? "✓" : idx + 1}
                  </span>
                  <span>{STATUS_LABELS[step]}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Alerts */}
      {actionError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/50 p-4 text-sm text-rose-200">
          <strong className="font-semibold">Action refused:</strong> {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/40 p-4 text-sm text-emerald-200">
          {actionSuccess}
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Request Details Card */}
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5 shadow-lg shadow-black/20">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3.5">
              <h2 className="text-sm font-semibold text-zinc-100">Request Details</h2>
              {!editable && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-400">
                  Locked after decision
                </span>
              )}
            </div>

            {editing ? (
              <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5 text-sm">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Customer Name</label>
                    <input
                      required
                      value={editForm.customer_name}
                      onChange={(e) => setEditForm({ ...editForm, customer_name: e.target.value })}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Customer Email</label>
                    <input
                      required
                      type="email"
                      value={editForm.customer_email}
                      onChange={(e) => setEditForm({ ...editForm, customer_email: e.target.value })}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Phone</label>
                    <input
                      value={editForm.customer_phone}
                      onChange={(e) => setEditForm({ ...editForm, customer_phone: e.target.value })}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Order ID</label>
                    <input
                      required
                      value={editForm.order_id}
                      onChange={(e) => setEditForm({ ...editForm, order_id: e.target.value })}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Item SKU</label>
                    <input
                      required
                      value={editForm.item_sku}
                      onChange={(e) => setEditForm({ ...editForm, item_sku: e.target.value })}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Item Name</label>
                    <input
                      required
                      value={editForm.item_name}
                      onChange={(e) => setEditForm({ ...editForm, item_name: e.target.value })}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Quantity</label>
                    <input
                      required
                      type="number"
                      min={1}
                      value={editForm.quantity}
                      onChange={(e) => setEditForm({ ...editForm, quantity: Number(e.target.value) })}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Reason</label>
                    <select
                      value={editForm.reason}
                      onChange={(e) => setEditForm({ ...editForm, reason: e.target.value as ReturnReason })}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100"
                    >
                      {REASONS.map((r) => (
                        <option key={r} value={r}>
                          {REASON_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-lg border border-zinc-700 px-3.5 py-1.5 text-xs text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            ) : (
              <dl className="mt-4 grid grid-cols-1 gap-5 text-sm sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-800/60 bg-zinc-950/50 p-3.5">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Customer
                  </dt>
                  <dd className="mt-1 font-medium text-zinc-100">{reqData.customer_name}</dd>
                  <dd className="text-xs text-zinc-400">{reqData.customer_email}</dd>
                  {reqData.customer_phone && (
                    <dd className="mt-0.5 font-mono text-xs text-zinc-400">
                      {reqData.customer_phone}
                    </dd>
                  )}
                </div>

                <div className="rounded-lg border border-zinc-800/60 bg-zinc-950/50 p-3.5">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Order & Item
                  </dt>
                  <dd className="mt-1 font-mono text-xs font-semibold text-emerald-400">
                    {reqData.order_id}
                  </dd>
                  <dd className="text-zinc-100">
                    {reqData.item_name}{" "}
                    <span className="font-mono text-xs text-zinc-400">({reqData.item_sku})</span>
                  </dd>
                  <dd className="mt-0.5 text-xs text-zinc-400">
                    Return units: <strong className="text-zinc-200">{reqData.quantity}</strong>
                  </dd>
                </div>

                <div className="rounded-lg border border-zinc-800/60 bg-zinc-950/50 p-3.5">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Return Reason
                  </dt>
                  <dd className="mt-1 font-medium text-zinc-100">{REASON_LABELS[reqData.reason]}</dd>
                </div>

                <div className="rounded-lg border border-zinc-800/60 bg-zinc-950/50 p-3.5">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Resolution
                  </dt>
                  <dd className="mt-1 font-medium text-zinc-100">
                    {reqData.resolution ? (
                      <>
                        {RESOLUTION_LABELS[reqData.resolution]}
                        {reqData.refund_amount ? (
                          <span className="ml-1.5 font-mono text-emerald-400">
                            ₹{Number(reqData.refund_amount).toFixed(2)}
                          </span>
                        ) : (
                          ""
                        )}
                      </>
                    ) : (
                      <span className="font-normal text-zinc-500">Pending decision</span>
                    )}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          {/* Immutable Notes Timeline */}
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5 shadow-lg shadow-black/20">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3.5">
              <h2 className="text-sm font-semibold text-zinc-100">
                Activity & Agent Notes ({reqData.notes.length})
              </h2>
              <span className="text-[11px] text-zinc-500">Append-only audit log</span>
            </div>

            <div className="mt-4 space-y-3">
              {reqData.notes.length === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-500">
                  No notes recorded on this request yet.
                </p>
              ) : (
                reqData.notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-zinc-800/80 bg-zinc-950/80 p-3.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-200">{n.author_name}</span>
                      <span className="font-mono text-[11px] text-zinc-500">
                        {new Date(n.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
                      {n.body}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddNote} className="mt-4 space-y-3 border-t border-zinc-800 pt-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  value={noteAuthor}
                  onChange={(e) => setNoteAuthor(e.target.value)}
                  placeholder="Agent name"
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none sm:w-44"
                />
                <span className="text-[11px] text-zinc-500">
                  Notes cannot be edited or deleted once posted.
                </span>
              </div>
              <textarea
                required
                rows={2}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Write an internal note..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !noteBody.trim()}
                className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-40"
              >
                Post Note
              </button>
            </form>
          </div>
        </div>

        {/* Right Sidebar: Legal Transitions */}
        <div className="space-y-4">
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5 shadow-lg shadow-black/20">
            <h2 className="border-b border-zinc-800 pb-3.5 text-sm font-semibold text-zinc-100">
              Workflow Actions
            </h2>

            {allowedNext.length === 0 ? (
              <p className="mt-4 text-xs leading-relaxed text-zinc-400">
                This request is in a terminal state (
                <strong className="text-zinc-200">{STATUS_LABELS[reqData.status]}</strong>). No
                further transitions are permitted.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {allowedNext.includes("APPROVED") && (
                  <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950/90 p-3.5">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                        Approval Resolution *
                      </label>
                      <select
                        value={resolution}
                        onChange={(e) => {
                          const val = e.target.value as ResolutionType;
                          setResolution(val);
                          if (val !== "REFUND") setRefundAmount("");
                        }}
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
                      >
                        {RESOLUTIONS.map((resOpt) => (
                          <option key={resOpt} value={resOpt}>
                            {RESOLUTION_LABELS[resOpt]}
                          </option>
                        ))}
                      </select>
                    </div>

                    {resolution === "REFUND" && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                          Refund Amount (₹) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          placeholder="e.g. 2499.00"
                          value={refundAmount}
                          onChange={(e) => setRefundAmount(e.target.value)}
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col gap-2.5">
                  {allowedNext.map((nextStatus) => {
                    const isReject = nextStatus === "REJECTED";
                    return (
                      <button
                        key={nextStatus}
                        disabled={busy}
                        onClick={() => handleTransition(nextStatus)}
                        className={`w-full rounded-lg px-4 py-2.5 text-xs font-semibold transition disabled:opacity-50 ${
                          isReject
                            ? "border border-rose-500/30 bg-rose-950/60 text-rose-200 hover:bg-rose-900/60"
                            : "bg-emerald-500 text-zinc-950 shadow-sm shadow-emerald-500/20 hover:bg-emerald-400"
                        }`}
                      >
                        Move to {STATUS_LABELS[nextStatus]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RequestDetailPage() {
  return (
    <Suspense
      fallback={<div className="py-12 text-center text-sm text-zinc-400">Loading request details...</div>}
    >
      <RequestDetailContent />
    </Suspense>
  );
}