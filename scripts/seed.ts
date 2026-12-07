import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { REASONS, RESOLUTIONS, STATUSES, type ReturnReason, type ReturnStatus, type ResolutionType } from "../src/lib/domain";

const CUSTOMERS = [
  ["Aarav Sharma", "aarav.sharma@example.com", "+91-98201-11001"],
  ["Priya Nair", "priya.nair@example.com", "+91-98201-11002"],
  ["Rohan Kulkarni", "rohan.k@example.com", "+91-98201-11003"],
  ["Ananya Desai", "ananya.desai@example.com", null],
  ["Vikram Patel", "vikram.patel@example.com", "+91-98201-11005"],
  ["Meera Joshi", "meera.joshi@example.com", "+91-98201-11006"],
  ["Kabir Verma", "kabir.verma@example.com", null],
  ["Sneha Iyer", "sneha.iyer@example.com", "+91-98201-11008"],
  ["Aditya Menon", "aditya.menon@example.com", "+91-98201-11009"],
  ["Kavya Reddy", "kavya.reddy@example.com", "+91-98201-11010"],
];

const CATALOG: [string, string, number][] = [
  ["SKU-ERGO-01", "ErgoSeat Pro Cushion", 2499.0],
  ["SKU-ARCH-02", "Dual-Arch Orthotic Insoles", 1199.0],
  ["SKU-NECK-03", "CloudRest Neck Pillow", 1699.0],
  ["SKU-DESK-04", "PostureBack Lumbar Support", 1899.0],
  ["SKU-MAT-05", "Acupressure Wellness Mat", 2199.0],
  ["SKU-SOCK-06", "Compression Ankle Sleeves (Pair)", 799.0],
];

const SAMPLE_NOTES = [
  ["Support Agent", "Customer shared unboxing photos confirming outer carton damage."],
  ["Senior Specialist", "Verified warehouse dispatch log; weight matched standard SKU spec."],
  ["Support Agent", "Requested size exchange from Medium to Large; stock confirmed in Pune hub."],
  ["Quality Team", "Batch inspection passed; item shows signs of extended outdoor wear."],
  ["Support Agent", "Customer confirmed UPI/original payment method details for refund payout."],
];

async function seed() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing");
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const schemaSql = fs.readFileSync(path.join(process.cwd(), "db", "schema.sql"), "utf8");

  await pool.query(schemaSql);
  await pool.query("TRUNCATE TABLE request_notes, return_requests RESTART IDENTITY CASCADE");
  await pool.query("ALTER SEQUENCE return_ref_seq RESTART WITH 1001");

  for (let i = 0; i < 35; i++) {
    const status: ReturnStatus = STATUSES[i % STATUSES.length];
    const reason: ReturnReason = REASONS[Math.floor(i / 2) % REASONS.length];
    const [customerName, customerEmail, customerPhone] = CUSTOMERS[i % CUSTOMERS.length];
    const [itemSku, itemName, unitPrice] = CATALOG[i % CATALOG.length];
    const quantity = (i % 3) + 1;
    const orderId = `ORD-${5001 + i}`;

    let resolution: ResolutionType | null = null;
    let refundAmount: number | null = null;

    if (status === "APPROVED" || status === "COMPLETED") {
      resolution = RESOLUTIONS[i % RESOLUTIONS.length];
      if (resolution === "REFUND") {
        refundAmount = Number((unitPrice * quantity).toFixed(2));
      }
    }

    const createdOffsetHours = (35 - i) * 6;
    const res = await pool.query<{ id: string }>(
      `INSERT INTO return_requests (
        customer_name, customer_email, customer_phone,
        order_id, item_sku, item_name, quantity,
        reason, status, resolution, refund_amount,
        created_at, updated_at
      ) VALUES (
        $1, $2, $3,
        $4, $5, $6, $7,
        $8, $9, $10, $11,
        NOW() - ($12 || ' hours')::interval,
        NOW() - ($12 || ' hours')::interval
      ) RETURNING id`,
      [
        customerName,
        customerEmail,
        customerPhone,
        orderId,
        itemSku,
        itemName,
        quantity,
        reason,
        status,
        resolution,
        refundAmount,
        createdOffsetHours,
      ]
    );

    const requestId = res.rows[0].id;

    if (i % 3 !== 0) {
      const noteCount = (i % 3) + 1;
      for (let n = 0; n < noteCount; n++) {
        const [author, body] = SAMPLE_NOTES[(i + n) % SAMPLE_NOTES.length];
        await pool.query(
          `INSERT INTO request_notes (request_id, author_name, body, created_at)
           VALUES ($1, $2, $3, NOW() - ($4 || ' hours')::interval)`,
          [requestId, author, body, Math.max(1, createdOffsetHours - (n + 1))]
        );
      }
    }
  }

  console.log("Seeded 35 return requests across all statuses and reasons.");
  await pool.end();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
