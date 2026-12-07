import { z } from "zod";
import { REASONS, RESOLUTIONS, STATUSES } from "./domain";

export const createRequestSchema = z.object({
  customer_name: z.string().trim().min(1, "Customer name is required").max(120),
  customer_email: z.string().trim().email("Valid email is required").max(255),
  customer_phone: z.string().trim().max(40).optional().nullable(),
  order_id: z.string().trim().min(1, "Order ID is required").max(64),
  item_sku: z.string().trim().min(1, "Item SKU is required").max(64),
  item_name: z.string().trim().min(1, "Item name is required").max(200),
  quantity: z.coerce.number().int("Quantity must be an integer").positive("Quantity must be greater than 0"),
  reason: z.enum(REASONS),
});

export const updateRequestSchema = z
  .object({
    customer_name: z.string().trim().min(1).max(120).optional(),
    customer_email: z.string().trim().email().max(255).optional(),
    customer_phone: z.string().trim().max(40).optional().nullable(),
    order_id: z.string().trim().min(1).max(64).optional(),
    item_sku: z.string().trim().min(1).max(64).optional(),
    item_name: z.string().trim().min(1).max(200).optional(),
    quantity: z.coerce.number().int().positive().optional(),
    reason: z.enum(REASONS).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const transitionRequestSchema = z
  .object({
    to_status: z.enum(STATUSES),
    resolution: z.enum(RESOLUTIONS).optional().nullable(),
    refund_amount: z.coerce.number().optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.to_status === "APPROVED") {
      if (!val.resolution) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["resolution"],
          message: "Resolution (REFUND, REPLACEMENT, or STORE_CREDIT) is required when approving a request.",
        });
      }
      if (val.resolution === "REFUND") {
        if (val.refund_amount === undefined || val.refund_amount === null || val.refund_amount <= 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["refund_amount"],
            message: "Refund amount must be greater than 0 when resolution is REFUND.",
          });
        }
      } else if (val.resolution && val.refund_amount !== undefined && val.refund_amount !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["refund_amount"],
          message: "Refund amount cannot be recorded unless resolution is REFUND.",
        });
      }
    } else {
      if (val.resolution !== undefined && val.resolution !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["resolution"],
          message: "Resolution can only be set when transitioning to APPROVED.",
        });
      }
      if (val.refund_amount !== undefined && val.refund_amount !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["refund_amount"],
          message: "Refund amount can only be set when approving with REFUND.",
        });
      }
    }
  });

export const createNoteSchema = z.object({
  author_name: z.string().trim().min(1).max(100).default("Support Agent"),
  body: z.string().trim().min(1, "Note body cannot be empty").max(2000),
});
