import { NextRequest } from "next/server";
import { pool } from "@/lib/db";
import { ok, fail } from "@/lib/api-response";
import { createRequestSchema } from "@/lib/validation";
import { REASONS, STATUSES, type ReturnReason, type ReturnStatus } from "@/lib/domain";

const ALLOWED_SORT_COLUMNS: Record<string, string> = {
  created_at: "created_at",
  updated_at: "updated_at",
  reference_code: "reference_code",
  customer_name: "customer_name",
  status: "status",
};

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() || "";
    const status = searchParams.get("status")?.trim() || "";
    const reason = searchParams.get("reason")?.trim() || "";
    const sortByParam = searchParams.get("sortBy") || "created_at";
    const sortOrderParam = (searchParams.get("sortOrder") || "desc").toLowerCase();
    const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(searchParams.get("limit") || "10", 10) || 10));

    if (status && !STATUSES.includes(status as ReturnStatus)) {
      return fail(400, "INVALID_FILTER", `Invalid status filter: ${status}`);
    }
    if (reason && !REASONS.includes(reason as ReturnReason)) {
      return fail(400, "INVALID_FILTER", `Invalid reason filter: ${reason}`);
    }
    if (!ALLOWED_SORT_COLUMNS[sortByParam]) {
      return fail(400, "INVALID_SORT", `Unsupported sortBy column: ${sortByParam}`);
    }
    if (sortOrderParam !== "asc" && sortOrderParam !== "desc") {
      return fail(400, "INVALID_SORT", "sortOrder must be 'asc' or 'desc'");
    }

    const conditions: string[] = ["deleted_at IS NULL"];
    const values: unknown[] = [];

    if (q) {
      values.push(`%${q}%`);
      const idx = values.length;
      conditions.push(
        `(reference_code ILIKE $${idx} OR customer_name ILIKE $${idx} OR customer_email ILIKE $${idx} OR order_id ILIKE $${idx})`
      );
    }

    if (status) {
      values.push(status);
      conditions.push(`status = $${values.length}`);
    }

    if (reason) {
      values.push(reason);
      conditions.push(`reason = $${values.length}`);
    }

    const whereClause = `WHERE ${conditions.join(" AND ")}`;
    const sortCol = ALLOWED_SORT_COLUMNS[sortByParam];
    const sortDir = sortOrderParam === "asc" ? "ASC" : "DESC";
    const offset = (page - 1) * limit;

    const countResult = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM return_requests ${whereClause}`,
      values
    );
    const total = Number.parseInt(countResult.rows[0]?.count || "0", 10);

    const dataValues = [...values, limit, offset];
    const rowsResult = await pool.query(
      `SELECT
        r.id, r.reference_code, r.customer_name, r.customer_email, r.customer_phone,
        r.order_id, r.item_sku, r.item_name, r.quantity, r.reason, r.status,
        r.resolution, r.refund_amount, r.created_at, r.updated_at,
        (SELECT COUNT(*)::int FROM request_notes n WHERE n.request_id = r.id) AS note_count
       FROM return_requests r
       ${whereClause}
       ORDER BY r.${sortCol} ${sortDir}, r.id DESC
       LIMIT $${dataValues.length - 1} OFFSET $${dataValues.length}`,
      dataValues
    );

    return ok(rowsResult.rows, 200, {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    console.error("GET /api/requests error:", err);
    return fail(500, "INTERNAL_ERROR", "Failed to fetch return requests.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = createRequestSchema.safeParse(body);

    if (!parsed.success) {
      return fail(400, "VALIDATION_ERROR", "Invalid request payload.", {
        issues: parsed.error.flatten().fieldErrors,
      });
    }

    const d = parsed.data;

    const dupCheck = await pool.query(
      `SELECT id, reference_code, status FROM return_requests
       WHERE LOWER(order_id) = LOWER($1)
         AND LOWER(item_sku) = LOWER($2)
         AND status NOT IN ('REJECTED', 'COMPLETED')
         AND deleted_at IS NULL
       LIMIT 1`,
      [d.order_id, d.item_sku]
    );

    if (dupCheck.rows.length > 0) {
      const existing = dupCheck.rows[0];
      return fail(
        409,
        "DUPLICATE_LIVE_REQUEST",
        `A live return request (${existing.reference_code}, status ${existing.status}) already exists for item ${d.item_sku} on order ${d.order_id}.`,
        { existingReference: existing.reference_code, existingStatus: existing.status }
      );
    }

    const inserted = await pool.query(
      `INSERT INTO return_requests (
        customer_name, customer_email, customer_phone,
        order_id, item_sku, item_name, quantity, reason
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        d.customer_name,
        d.customer_email,
        d.customer_phone || null,
        d.order_id,
        d.item_sku,
        d.item_name,
        d.quantity,
        d.reason,
      ]
    );

    return ok(inserted.rows[0], 201);
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && "code" in err && (err as { code: string }).code === "23505") {
      return fail(
        409,
        "DUPLICATE_LIVE_REQUEST",
        "A live return request already exists for this order and item."
      );
    }
    console.error("POST /api/requests error:", err);
    return fail(500, "INTERNAL_ERROR", "Failed to create return request.");
  }
}
