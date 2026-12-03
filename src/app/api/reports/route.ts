export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import {
  accountReport,
  dailySeries,
  deviceReport,
  geoReport,
  offerReport,
  reportUserIds,
} from "@/lib/reports";
import { errorResponse } from "@/lib/api/errors";

function csv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [headers.join(","), ...rows.map((r) => headers.map((h) => escape(r[h])).join(","))].join("\n");
}

export async function GET(req: NextRequest) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "reports.view")) throw new HttpError(403, "You cannot view reports");
    const ids = await reportUserIds(me);

    const type = req.nextUrl.searchParams.get("type") ?? "daily";
    const fromParam = req.nextUrl.searchParams.get("from");
    const toParam = req.nextUrl.searchParams.get("to");
    const format = req.nextUrl.searchParams.get("format");

    const toDate = toParam ? new Date(toParam) : new Date();
    const fromDate = fromParam ? new Date(fromParam) : new Date(toDate.getTime() - 29 * 86400000);
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
      throw new HttpError(400, "Invalid date range");
    }
    const toExclusive = new Date(Date.UTC(toDate.getUTCFullYear(), toDate.getUTCMonth(), toDate.getUTCDate() + 1));
    const from = new Date(Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate()));

    let rows: Record<string, unknown>[] = [];
    if (type === "daily") rows = (await dailySeries(ids, from, toExclusive)) as unknown as Record<string, unknown>[];
    else if (type === "offers") rows = (await offerReport(ids, from, toExclusive)) as unknown as Record<string, unknown>[];
    else if (type === "accounts") rows = (await accountReport(ids, from, toExclusive)) as unknown as Record<string, unknown>[];
    else if (type === "countries") rows = (await geoReport(ids, from, toExclusive)) as unknown as Record<string, unknown>[];
    else if (type === "devices") rows = (await deviceReport(ids, from, toExclusive)) as unknown as Record<string, unknown>[];
    else throw new HttpError(400, "Unknown report type");

    if (format === "csv") {
      return new NextResponse(csv(rows), {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="tasksio-${type}-${from.toISOString().slice(0, 10)}.csv"`,
          "cache-control": "private, no-store",
        },
      });
    }

    return NextResponse.json({
      type,
      from: from.toISOString().slice(0, 10),
      to: toDate.toISOString().slice(0, 10),
      rows,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
