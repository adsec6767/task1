import { z } from "zod";
import { isHttpUrl } from "@/lib/urls";

const httpUrl = z.string().min(8).max(2048).refine(isHttpUrl, "Must be a valid http(s) URL");
const optionalHttpUrl = z
  .string()
  .max(2048)
  .optional()
  .nullable()
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v == null || isHttpUrl(v), "Must be a valid http(s) URL");

const moneyInput = z
  .union([z.number(), z.string()])
  .transform((v) => (typeof v === "number" ? v : Number(v)))
  .refine((v) => Number.isFinite(v) && v >= 0, "Must be a positive amount");

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const BootstrapSchema = z.object({
  token: z.string().min(20),
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(10).max(200),
});

export const CreateAccountSchema = z.object({
  fullName: z.string().min(2).max(120),
  username: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[a-zA-Z0-9_.-]+$/, "Only letters, numbers, _ . -"),
  email: z.string().email(),
  password: z.string().min(10).max(200),
  role: z.enum(["admin", "employee", "publisher", "affiliate"]),
  parentId: z.string().uuid(),
  whatsapp: z.string().max(30).optional(),
  company: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

export const UpdateAccountSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  whatsapp: z.string().max(30).optional().nullable(),
  company: z.string().max(120).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  status: z.enum(["active", "suspended", "archived"]).optional(),
  password: z.string().min(10).max(200).optional(),
});

export const CreateOfferSchema = z.object({
  name: z.string().min(2).max(160),
  advertiser: z.string().max(120).optional().nullable(),
  network: z.string().max(120).optional().nullable(),
  originalUrl: httpUrl,
  trackingUrl: httpUrl,
  postbackUrl: optionalHttpUrl,
  originalPayout: moneyInput.refine((v) => v > 0, "Payout must be greater than zero"),
  currency: z.string().length(3).default("INR"),
  countries: z.array(z.string().max(60)).max(100).default([]),
  category: z.string().max(80).optional().nullable(),
  description: z.string().max(5000).optional().nullable(),
  allowedTraffic: z.array(z.string().max(80)).max(50).default([]),
  restrictions: z.string().max(5000).optional().nullable(),
  autoApprove: z.boolean().default(false),
});

export const UpdateOfferSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  advertiser: z.string().max(120).optional().nullable(),
  network: z.string().max(120).optional().nullable(),
  originalPayout: moneyInput.optional(),
  originalUrl: httpUrl.optional(),
  trackingUrl: httpUrl.optional(),
  postbackUrl: optionalHttpUrl,
  countries: z.array(z.string().max(60)).max(100).optional(),
  category: z.string().max(80).optional().nullable(),
  description: z.string().max(5000).optional().nullable(),
  allowedTraffic: z.array(z.string().max(80)).max(50).optional(),
  restrictions: z.string().max(5000).optional().nullable(),
  autoApprove: z.boolean().optional(),
  status: z.enum(["draft", "pending", "approved", "active", "paused", "disabled", "rejected", "archived"]).optional(),
  rejectionReason: z.string().max(2000).optional().nullable(),
});

export const AssignOfferSchema = z.object({
  userId: z.string().uuid(),
  payout: moneyInput,
  maxDownstreamPayout: moneyInput,
  cutbackClickPct: z.number().min(0).max(100).default(0),
  cutbackConvPct: z.number().min(0).max(100).default(0),
  cutbackClickFixed: moneyInput.default(0),
  cutbackConvFixed: moneyInput.default(0),
  reason: z.string().max(1000).optional(),
});

export const ShortLinkSchema = z.object({
  offerId: z.string().uuid(),
  domainId: z.string().uuid(),
  code: z
    .string()
    .min(3)
    .max(24)
    .regex(/^[a-zA-Z0-9_-]+$/, "Only letters, numbers, _ and -")
    .optional(),
  title: z.string().max(160).optional().nullable(),
  destination: httpUrl,
});

export const UpdateShortLinkSchema = z.object({
  title: z.string().max(160).optional().nullable(),
  destination: httpUrl.optional(),
  offerId: z.string().uuid().optional(),
  active: z.boolean().optional(),
});

export const DomainSchema = z.object({
  host: z
    .string()
    .min(3)
    .max(120)
    .regex(/^[a-zA-Z0-9.-]+(:\d+)?$/, "Enter a hostname without http://"),
  baseUrl: httpUrl,
  status: z.enum(["pending", "verified", "disabled"]).default("pending"),
  isPrimary: z.boolean().default(false),
});

export const ReviewConversionSchema = z.object({
  action: z.enum(["approve", "reject", "reverse"]),
  reason: z.string().max(1000).optional(),
});

export const WithdrawalRequestSchema = z.object({
  amount: moneyInput.refine((v) => v > 0, "Amount must be greater than zero"),
  method: z.enum(["bank", "upi", "paypal", "usdt", "other"]),
  details: z.record(z.string().max(500)).default({}),
});

export const ReviewWithdrawalSchema = z.object({
  action: z.enum(["approve", "reject", "process", "pay"]),
  reference: z.string().max(120).optional(),
  note: z.string().max(2000).optional(),
});

export const TicketSchema = z.object({
  subject: z.string().min(3).max(160),
  category: z.string().min(2).max(60),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  message: z.string().min(5).max(10000),
});

export const TicketMessageSchema = z.object({
  body: z.string().min(1).max(10000),
  isInternal: z.boolean().default(false),
});

export const TicketUpdateSchema = z.object({
  status: z.enum(["open", "pending", "in_progress", "waiting_user", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  assignedToId: z.string().uuid().nullable().optional(),
});

export const SupportSettingsSchema = z.object({
  email: z.string().email().max(190).optional().nullable(),
  whatsapp: z.string().max(40).optional().nullable(),
  telegram: z.string().max(120).optional().nullable(),
  availability: z.string().max(190).optional().nullable(),
  instructions: z.string().max(5000).optional().nullable(),
});

export const PlatformSettingsSchema = z.object({
  platformName: z.string().min(2).max(120),
  currency: z.string().length(3),
  minWithdrawal: moneyInput,
  announcement: z.string().max(2000).optional().nullable(),
});

export const NotificationReadSchema = z.object({
  id: z.string().uuid().optional(),
  all: z.boolean().optional(),
});
