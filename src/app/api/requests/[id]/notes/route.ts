import { NextRequest } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { ok, fail } from "@/lib/api-response";
import { createNoteSchema } from "@/lib/validation";

const uuidSchema = z.string().uuid();
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return fail(400, "INVALID_ID", "Request ID must be a valid UUID.");
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = createNoteSchema.safeParse(body);

    if (!parsed.success) {
      return fail(400, "VALIDATION_ERROR", "Invalid note payload.", {
        issues: parsed.error.flatten().fieldErrors,
      });
    }

    const existsRes = await pool.query(
      `SELECT id FROM return_requests WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );

    if (existsRes.rows.length === 0) {
      return fail(404, "NOT_FOUND", "Return request not found.");
    }

    const noteRes = await pool.query(
      `INSERT INTO request_notes (request_id, author_name, body)
       VALUES ($1, $2, $3)
       RETURNING id, request_id, author_name, body, created_at`,
      [id, parsed.data.author_name, parsed.data.body]
    );

    return ok(noteRes.rows[0], 201);
  } catch (err) {
    console.error("POST /api/requests/[id]/notes error:", err);
    return fail(500, "INTERNAL_ERROR", "Failed to append note.");
  }
}
