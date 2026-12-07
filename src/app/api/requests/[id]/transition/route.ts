import { NextRequest } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { ok, fail } from "@/lib/api-response";
import { transitionRequestSchema } from "@/lib/validation";
import { canTransition, getAllowedTransitions, type ReturnStatus } from "@/lib/domain";

const uuidSchema = z.string().uuid();
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return fail(400, "INVALID_ID", "Request ID must be a valid UUID.");
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = transitionRequestSchema.safeParse(body);

    if (!parsed.success) {
      return fail(422, "INVALID_TRANSITION_PAYLOAD", "Transition validation failed.", {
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

    const fromStatus = existingRes.rows[0].status;
    const { to_status, resolution, refund_amount } = parsed.data;

    if (!canTransition(fromStatus, to_status)) {
      return fail(
        422,
        "ILLEGAL_STATUS_TRANSITION",
        `Cannot transition from ${fromStatus} to ${to_status}.`,
        {
          from: fromStatus,
          to: to_status,
          allowedTransitions: getAllowedTransitions(fromStatus),
        }
      );
    }

    const updatedRes =
      to_status === "APPROVED"
        ? await pool.query(
            `UPDATE return_requests
             SET status = $1,
                 resolution = $2,
                 refund_amount = $3,
                 updated_at = NOW()
             WHERE id = $4 AND deleted_at IS NULL
             RETURNING *`,
            [to_status, resolution, resolution === "REFUND" ? refund_amount : null, id]
          )
        : await pool.query(
            `UPDATE return_requests
             SET status = $1,
                 updated_at = NOW()
             WHERE id = $2 AND deleted_at IS NULL
             RETURNING *`,
            [to_status, id]
          );

    return ok(updatedRes.rows[0]);
  } catch (err) {
    console.error("POST /api/requests/[id]/transition error:", err);
    return fail(500, "INTERNAL_ERROR", "Failed to transition request status.");
  }
}
