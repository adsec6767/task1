import {
  pgTable, uuid, text, varchar, timestamp, integer, boolean,
  numeric, jsonb, index, uniqueIndex, pgEnum,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const roleEnum = pgEnum("role", ["owner", "admin", "employee", "publisher", "affiliate"]);
export const accountStatusEnum = pgEnum("account_status", ["active", "suspended", "archived"]);
export const offerStatusEnum = pgEnum("offer_status", [
  "draft", "pending", "approved", "active", "paused", "disabled", "rejected", "archived",
]);
export const conversionStatusEnum = pgEnum("conversion_status", ["pending", "approved", "rejected", "reversed"]);
export const withdrawalStatusEnum = pgEnum("withdrawal_status", ["pending", "approved", "processing", "paid", "rejected"]);
export const ticketStatusEnum = pgEnum("ticket_status", [
  "open", "pending", "in_progress", "waiting_user", "resolved", "closed",
]);
export const domainStatusEnum = pgEnum("domain_status", ["pending", "verified", "disabled"]);
export const earningStatusEnum = pgEnum("earning_status", ["pending", "approved", "reversed"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: varchar("full_name", { length: 120 }).notNull(),
  username: varchar("username", { length: 60 }).notNull(),
  email: varchar("email", { length: 190 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull(),
  status: accountStatusEnum("status").notNull().default("active"),
  parentId: uuid("parent_id"),
  createdById: uuid("created_by_id"),
  whatsapp: varchar("whatsapp", { length: 30 }),
  company: varchar("company", { length: 120 }),
  notes: text("notes"),
  sessionVersion: integer("session_version").notNull().default(0),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  emailUq: uniqueIndex("users_email_uq").on(t.email),
  userUq: uniqueIndex("users_username_uq").on(t.username),
  parentIdx: index("users_parent_idx").on(t.parentId),
  roleIdx: index("users_role_idx").on(t.role),
  singleOwner: uniqueIndex("users_single_owner").on(sql`(role)`).where(sql`role = 'owner'`),
}));

export const offers = pgTable("offers", {
  id: uuid("id").primaryKey().defaultRandom(),
  offerNumber: integer("offer_number").notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  advertiser: varchar("advertiser", { length: 120 }),
  network: varchar("network", { length: 120 }),
  originalUrl: text("original_url").notNull(),
  trackingUrl: text("tracking_url").notNull(),
  postbackUrl: text("postback_url"),
  postbackSecret: varchar("postback_secret", { length: 64 }).notNull().default(""),
  originalPayout: numeric("original_payout", { precision: 14, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default("INR"),
  countries: jsonb("countries").$type<string[]>().notNull().default([]),
  category: varchar("category", { length: 80 }),
  description: text("description"),
  allowedTraffic: jsonb("allowed_traffic").$type<string[]>().notNull().default([]),
  restrictions: text("restrictions"),
  status: offerStatusEnum("status").notNull().default("draft"),
  approvalStatus: varchar("approval_status", { length: 20 }).notNull().default("pending"),
  rejectionReason: text("rejection_reason"),
  autoApprove: boolean("auto_approve").notNull().default(false),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdById: uuid("created_by_id").notNull().references(() => users.id),
  ownerScopeId: uuid("owner_scope_id").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  numberUq: uniqueIndex("offers_number_uq").on(t.offerNumber),
  scopeIdx: index("offers_scope_idx").on(t.ownerScopeId),
  statusIdx: index("offers_status_idx").on(t.status),
  createdIdx: index("offers_created_idx").on(t.createdById),
}));

export const offerAssignments = pgTable("offer_assignments", {
  id: uuid("id").primaryKey().defaultRandom(),
  offerId: uuid("offer_id").notNull().references(() => offers.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  assignedById: uuid("assigned_by_id").notNull().references(() => users.id),
  payout: numeric("payout", { precision: 14, scale: 2 }).notNull(),
  maxDownstreamPayout: numeric("max_downstream_payout", { precision: 14, scale: 2 }).notNull(),
  cutbackClickPct: numeric("cutback_click_pct", { precision: 5, scale: 2 }).notNull().default("0"),
  cutbackConvPct: numeric("cutback_conv_pct", { precision: 5, scale: 2 }).notNull().default("0"),
  cutbackClickFixed: numeric("cutback_click_fixed", { precision: 14, scale: 2 }).notNull().default("0"),
  cutbackConvFixed: numeric("cutback_conv_fixed", { precision: 14, scale: 2 }).notNull().default("0"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uq: uniqueIndex("assign_offer_user_uq").on(t.offerId, t.userId),
  userIdx: index("assign_user_idx").on(t.userId),
}));

export const shortLinks = pgTable("short_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: varchar("code", { length: 24 }).notNull(),
  domain: varchar("domain", { length: 120 }).notNull(),
  userId: uuid("user_id").notNull().references(() => users.id),
  offerId: uuid("offer_id").references(() => offers.id),
  title: varchar("title", { length: 160 }),
  destination: text("destination").notNull(),
  clickCount: integer("click_count").notNull().default(0),
  uniqueClickCount: integer("unique_click_count").notNull().default(0),
  lastClickAt: timestamp("last_click_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  codeUq: uniqueIndex("short_code_uq").on(t.domain, t.code),
  globalCodeUq: uniqueIndex("short_code_global_uq").on(t.code),
  userIdx: index("short_user_idx").on(t.userId),
}));

export const clicks = pgTable("clicks", {
  id: uuid("id").primaryKey().defaultRandom(),
  offerId: uuid("offer_id").notNull().references(() => offers.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  shortLinkId: uuid("short_link_id").references(() => shortLinks.id),
  clickToken: varchar("click_token", { length: 32 }).notNull(),
  visitorHash: varchar("visitor_hash", { length: 64 }),
  ipHash: varchar("ip_hash", { length: 64 }),
  userAgent: text("user_agent"),
  country: varchar("country", { length: 2 }),
  device: varchar("device", { length: 20 }),
  referrer: text("referrer"),
  source: varchar("source", { length: 80 }),
  campaign: varchar("campaign", { length: 80 }),
  subId: varchar("sub_id", { length: 120 }),
  destinationSnapshot: text("destination_snapshot"),
  isUnique: boolean("is_unique").notNull().default(true),
  isDuplicate: boolean("is_duplicate").notNull().default(false),
  isInvalid: boolean("is_invalid").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  clickTokenUq: uniqueIndex("click_token_uq").on(t.clickToken),
  offerIdx: index("clicks_offer_idx").on(t.offerId),
  userIdx: index("clicks_user_idx").on(t.userId),
  createdIdx: index("clicks_created_idx").on(t.createdAt),
  linkIdx: index("clicks_link_idx").on(t.shortLinkId),
  visitorIdx: index("clicks_visitor_idx").on(t.visitorHash),
}));

export const conversions = pgTable("conversions", {
  id: uuid("id").primaryKey().defaultRandom(),
  clickId: uuid("click_id").references(() => clicks.id),
  offerId: uuid("offer_id").notNull().references(() => offers.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  txId: varchar("tx_id", { length: 120 }).notNull(),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  payoutAtTime: numeric("payout_at_time", { precision: 14, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  country: varchar("country", { length: 2 }),
  device: varchar("device", { length: 20 }),
  status: conversionStatusEnum("status").notNull().default("pending"),
  rawPayload: jsonb("raw_payload"),
  approvedById: uuid("approved_by_id").references(() => users.id),
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
}, (t) => ({
  txUq: uniqueIndex("conv_tx_uq").on(t.offerId, t.txId),
  clickUq: uniqueIndex("conv_click_uq").on(t.clickId),
  userIdx: index("conv_user_idx").on(t.userId),
  createdIdx: index("conv_created_idx").on(t.createdAt),
  statusIdx: index("conv_status_idx").on(t.status),
}));

export const withdrawals = pgTable("withdrawals", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  method: varchar("method", { length: 40 }).notNull(),
  details: jsonb("details").$type<Record<string, string>>().notNull(),
  status: withdrawalStatusEnum("status").notNull().default("pending"),
  reviewedById: uuid("reviewed_by_id").references(() => users.id),
  txRef: varchar("tx_ref", { length: 120 }),
  internalNotes: text("internal_notes"),
  rejectionReason: text("rejection_reason"),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userIdx: index("wd_user_idx").on(t.userId),
  statusIdx: index("wd_status_idx").on(t.status),
  createdIdx: index("wd_created_idx").on(t.requestedAt),
}));

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id),
  conversionId: uuid("conversion_id").references(() => conversions.id),
  withdrawalId: uuid("withdrawal_id"),
  type: varchar("type", { length: 40 }).notNull(),
  direction: varchar("direction", { length: 10 }).notNull().default("credit"),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("completed"),
  reference: varchar("reference", { length: 120 }),
  note: text("note"),
  createdById: uuid("created_by_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const supportTickets = pgTable("support_tickets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id),
  assignedToId: uuid("assigned_to_id").references(() => users.id),
  subject: varchar("subject", { length: 160 }).notNull(),
  category: varchar("category", { length: 60 }).notNull(),
  priority: varchar("priority", { length: 20 }).notNull().default("normal"),
  status: ticketStatusEnum("status").notNull().default("open"),
  lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userIdx: index("ticket_user_idx").on(t.userId),
  statusIdx: index("ticket_status_idx").on(t.status),
  assignedIdx: index("ticket_assigned_idx").on(t.assignedToId),
  createdIdx: index("ticket_created_idx").on(t.createdAt),
}));

export const supportMessages = pgTable("support_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  ticketId: uuid("ticket_id").notNull().references(() => supportTickets.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  isInternal: boolean("is_internal").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  ticketIdx: index("msg_ticket_idx").on(t.ticketId),
}));

export const supportAttachments = pgTable("support_attachments", {
  id: uuid("id").primaryKey().defaultRandom(),
  ticketId: uuid("ticket_id").notNull().references(() => supportTickets.id, { onDelete: "cascade" }),
  messageId: uuid("message_id").references(() => supportMessages.id, { onDelete: "cascade" }),
  uploadedById: uuid("uploaded_by_id").notNull().references(() => users.id),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  mimeType: varchar("mime_type", { length: 120 }).notNull(),
  size: integer("size").notNull(),
  storageKey: varchar("storage_key", { length: 255 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  ticketIdx: index("attach_ticket_idx").on(t.ticketId),
}));

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 40 }).notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  body: text("body"),
  link: text("link"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userIdx: index("notif_user_idx").on(t.userId),
  readIdx: index("notif_read_idx").on(t.readAt),
  createdIdx: index("notif_created_idx").on(t.createdAt),
}));

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: uuid("actor_id").references(() => users.id),
  action: varchar("action", { length: 80 }).notNull(),
  targetType: varchar("target_type", { length: 40 }),
  targetId: varchar("target_id", { length: 120 }),
  context: jsonb("context"),
  status: varchar("status", { length: 20 }).notNull().default("success"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  actorIdx: index("audit_actor_idx").on(t.actorId),
  actionIdx: index("audit_action_idx").on(t.action),
  createdIdx: index("audit_created_idx").on(t.createdAt),
}));

export const domains = pgTable("domains", {
  id: uuid("id").primaryKey().defaultRandom(),
  host: varchar("host", { length: 120 }).notNull(),
  baseUrl: varchar("base_url", { length: 190 }).notNull(),
  status: domainStatusEnum("status").notNull().default("pending"),
  isPrimary: boolean("is_primary").notNull().default(false),
  createdById: uuid("created_by_id").references(() => users.id),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  hostUq: uniqueIndex("domains_host_uq").on(t.host),
  statusIdx: index("domains_status_idx").on(t.status),
}));

export const supportSettings = pgTable("support_settings", {
  id: integer("id").primaryKey().default(1),
  email: varchar("email", { length: 190 }),
  whatsapp: varchar("whatsapp", { length: 40 }),
  telegram: varchar("telegram", { length: 120 }),
  availability: varchar("availability", { length: 190 }),
  instructions: text("instructions"),
  updatedById: uuid("updated_by_id").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const platformSettings = pgTable("platform_settings", {
  id: integer("id").primaryKey().default(1),
  platformName: varchar("platform_name", { length: 120 }).notNull().default("TASKSIO"),
  currency: varchar("currency", { length: 3 }).notNull().default("INR"),
  minWithdrawal: numeric("min_withdrawal", { precision: 14, scale: 2 }).notNull().default("500.00"),
  announcement: text("announcement"),
  updatedById: uuid("updated_by_id").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const payoutHistory = pgTable("payout_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  offerId: uuid("offer_id").notNull().references(() => offers.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id),
  oldPayout: numeric("old_payout", { precision: 14, scale: 2 }),
  newPayout: numeric("new_payout", { precision: 14, scale: 2 }).notNull(),
  oldMaxDownstream: numeric("old_max_downstream", { precision: 14, scale: 2 }),
  newMaxDownstream: numeric("new_max_downstream", { precision: 14, scale: 2 }).notNull(),
  actorId: uuid("actor_id").references(() => users.id),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  offerIdx: index("payout_hist_offer_idx").on(t.offerId),
}));

export const cutbackHistory = pgTable("cutback_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  offerId: uuid("offer_id").notNull().references(() => offers.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id),
  clickPct: numeric("click_pct", { precision: 5, scale: 2 }).notNull(),
  convPct: numeric("conv_pct", { precision: 5, scale: 2 }).notNull(),
  clickFixed: numeric("click_fixed", { precision: 14, scale: 2 }).notNull(),
  convFixed: numeric("conv_fixed", { precision: 14, scale: 2 }).notNull(),
  actorId: uuid("actor_id").references(() => users.id),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  offerIdx: index("cutback_hist_offer_idx").on(t.offerId),
}));

export const shortLinkDestinations = pgTable("short_link_destinations", {
  id: uuid("id").primaryKey().defaultRandom(),
  shortLinkId: uuid("short_link_id").notNull().references(() => shortLinks.id, { onDelete: "cascade" }),
  oldDestination: text("old_destination").notNull(),
  newDestination: text("new_destination").notNull(),
  actorId: uuid("actor_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  linkIdx: index("dest_hist_link_idx").on(t.shortLinkId),
}));

export const postbackLogs = pgTable("postback_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  offerId: uuid("offer_id").references(() => offers.id),
  clickId: uuid("click_id").references(() => clicks.id),
  txId: varchar("tx_id", { length: 120 }),
  ip: varchar("ip", { length: 64 }),
  rawQuery: jsonb("raw_query"),
  status: varchar("status", { length: 20 }).notNull(),
  message: text("message"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  offerIdx: index("postback_offer_idx").on(t.offerId),
  createdIdx: index("postback_created_idx").on(t.createdAt),
}));

export const earnings = pgTable("earnings", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversionId: uuid("conversion_id").notNull().references(() => conversions.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  status: earningStatusEnum("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
}, (t) => ({
  convUserUq: uniqueIndex("earnings_conv_user_uq").on(t.conversionId, t.userId),
  userIdx: index("earnings_user_idx").on(t.userId),
  statusIdx: index("earnings_status_idx").on(t.status),
  createdIdx: index("earnings_created_idx").on(t.createdAt),
}));

export const transactions = pgTable("transactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id),
  type: varchar("type", { length: 40 }).notNull(),
  direction: varchar("direction", { length: 10 }).notNull(),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("completed"),
  referenceType: varchar("reference_type", { length: 40 }),
  referenceId: varchar("reference_id", { length: 120 }),
  idempotencyKey: varchar("idempotency_key", { length: 190 }),
  note: text("note"),
  createdById: uuid("created_by_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userIdx: index("tx_user_idx").on(t.userId),
  createdIdx: index("tx_created_idx").on(t.createdAt),
  idemUq: uniqueIndex("transactions_idempotency_uq").on(t.idempotencyKey),
}));
