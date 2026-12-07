import { NextRequest } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { ok, fail } from "@/lib/api-response";
import { updateRequestSchema } from "@/lib/validation";
import { canEditDetails, canRemoveRequest, type ReturnStatus } from "@/lib/domain";

const uuidSchema = z.string().uuid();
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return fail(400, "INVALID_ID", "Request ID must be a valid UUID.");
  }

  try {
    const reqResult = await pool.query(
      `SELECT id, reference_code, customer_name, customer_email, customer_phone,
              order_id, item_sku, item_name, quantity, reason, status,
              resolution, refund_amount, created_at, updated_at
       FROM return_requests
       WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );

    if (reqResult.rows.length === 0) {
      return fail(404, "NOT_FOUND", "Return request not found.");
    }

    const notesResult = await pool.query(
      `SELECT id, author_name, body, created_at
       FROM request_notes
       WHERE request_id = $1
       ORDER BY created_at ASC`,
      [id]
    );

    return ok({
      ...reqResult.rows[0],
      notes: notesResult.rows,
    });
  } catch (err) {
    console.error("GET /api/requests/[id] error:", err);
    return fail(500, "INTERNAL_ERROR", "Failed to load return request.");
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return fail(400, "INVALID_ID", "Request ID must be a valid UUID.");
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = updateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return fail(400, "VALIDATION_ERROR", "Invalid update fields.", {
        issues: parsed.error.flatten().fieldErrors,
      });
    }

    const existingRes = await pool.query<{ status: ReturnStatus }>(
      `SELECT status FROM return_requests WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );

    if (existingRes.rows.length === 0) {
      return fail(404, "NOT_FOUND", "Return request not found.");
    }

    const current = existingRes.rows[0];

    if (!canEditDetails(current.status)) {
      return fail(
        409,
        "REQUEST_LOCKED",
        `Request details cannot be edited once status is ${current.status}. You may still add notes.`,
        { status: current.status }
      );
    }

    const updates = parsed.data;
    const setClauses: string[] = ["updated_at = NOW()"];
    const values: unknown[] = [];

    for (const [key, val] of Object.entries(updates)) {
      if (val !== undefined) {
        values.push(val);
        setClauses.push(`${key} = $${values.length}`);
      }
    }

    values.push(id);
    const updatedRes = await pool.query(
      `UPDATE return_requests
       SET ${setClauses.join(", ")}
       WHERE id = $${values.length} AND deleted_at IS NULL
       RETURNING *`,
      values
    );

    return ok(updatedRes.rows[0]);
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && "code" in err && (err as { code: string }).code === "23505") {
      return fail(409, "DUPLICATE_LIVE_REQUEST", "Another live request already exists for that order and item.");
    }
    console.error("PATCH /api/requests/[id] error:", err);
    return fail(500, "INTERNAL_ERROR", "Failed to update return request.");
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return fail(400, "INVALID_ID", "Request ID must be a valid UUID.");
  }

  try {
    const existingRes = await pool.query<{ status: ReturnStatus }>(
      `SELECT status FROM return_requests WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );

    if (existingRes.rows.length === 0) {
      return fail(404, "NOT_FOUND", "Return request not found.");
    }

    const currentStatus = existingRes.rows[0].status;

    if (!canRemoveRequest(currentStatus)) {
      return fail(
        409,
        "REMOVAL_FORBIDDEN",
        `Requests in ${currentStatus} status cannot be removed. Only OPEN or REJECTED requests may be removed.`,
        { status: currentStatus }
      );
    }

    await pool.query(
      `UPDATE return_requests SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [id]
    );

    return ok({ id, removed: true });
  } catch (err) {
    console.error("DELETE /api/requests/[id] error:", err);
    return fail(500, "INTERNAL_ERROR", "Failed to remove return request.");
  }
}
