export type Role = "owner" | "admin" | "employee" | "publisher" | "affiliate";

export const ROLE_RANK: Record<Role, number> = {
  owner: 100,
  admin: 80,
  employee: 60,
  publisher: 40,
  affiliate: 20,
};

export const ROLE_CREATABLE: Record<Role, Role[]> = {
  owner: ["admin"],
  admin: ["employee", "publisher", "affiliate"],
  employee: ["publisher", "affiliate"],
  publisher: ["affiliate"],
  affiliate: [],
};

export type Action =
  | "accounts.view"
  | "accounts.create"
  | "accounts.update"
  | "accounts.archive"
  | "offers.view"
  | "offers.create"
  | "offers.edit"
  | "offers.approve"
  | "offers.archive"
  | "offers.assign"
  | "links.view"
  | "links.create"
  | "links.edit"
  | "conversions.manage"
  | "finance.view"
  | "withdrawals.request"
  | "withdrawals.review"
  | "reports.view"
  | "reports.export"
  | "support.viewAll"
  | "support.manage"
  | "settings.support"
  | "settings.platform"
  | "domains.manage"
  | "audit.view";

const OWNER: Action[] = [
  "accounts.view", "accounts.create", "accounts.update", "accounts.archive",
  "offers.view", "offers.create", "offers.edit", "offers.approve", "offers.archive", "offers.assign",
  "links.view", "links.create", "links.edit",
  "conversions.manage", "finance.view", "withdrawals.request", "withdrawals.review",
  "reports.view", "reports.export", "support.viewAll", "support.manage",
  "settings.support", "settings.platform", "domains.manage", "audit.view",
];

const ADMIN: Action[] = [
  "accounts.view", "accounts.create", "accounts.update", "accounts.archive",
  "offers.view", "offers.create", "offers.edit", "offers.approve", "offers.archive", "offers.assign",
  "links.view", "links.create", "links.edit",
  "conversions.manage", "finance.view", "withdrawals.request", "withdrawals.review",
  "reports.view", "reports.export", "support.viewAll", "support.manage",
  "settings.support", "audit.view",
];

const EMPLOYEE: Action[] = [
  "accounts.view", "accounts.create", "accounts.update",
  "offers.view", "offers.create", "offers.edit", "offers.assign",
  "links.view", "links.create", "links.edit",
  "conversions.manage", "finance.view", "withdrawals.request",
  "reports.view", "reports.export", "support.viewAll", "support.manage",
];

const PUBLISHER: Action[] = [
  "accounts.view", "accounts.create", "accounts.update",
  "offers.view", "offers.assign",
  "links.view", "links.create", "links.edit",
  "finance.view", "withdrawals.request", "reports.view", "reports.export",
];

const AFFILIATE: Action[] = [
  "offers.view",
  "links.view", "links.create", "links.edit",
  "finance.view", "withdrawals.request", "reports.view", "reports.export",
];

const CAPABILITIES: Record<Role, Set<Action>> = {
  owner: new Set(OWNER),
  admin: new Set(ADMIN),
  employee: new Set(EMPLOYEE),
  publisher: new Set(PUBLISHER),
  affiliate: new Set(AFFILIATE),
};

export function can(role: string, action: Action): boolean {
  return CAPABILITIES[role as Role]?.has(action) ?? false;
}
