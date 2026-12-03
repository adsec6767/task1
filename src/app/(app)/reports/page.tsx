import Link from "next/link";
import { requireAuth } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import {
  accountReport,
  dailySeries,
  deviceReport,
  geoReport,
  offerReport,
  reportUserIds,
} from "@/lib/reports";
import { formatMoney, formatNumber } from "@/lib/money";
import { StatCard, EmptyState } from "@/components/ui/StatCard";
import { TrendChart } from "@/components/ui/TrendChart";
import { Download, MousePointerClick, Receipt, Wallet } from "lucide-react";

export const dynamic = "force-dynamic";

function isoDay(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: { from?: string; to?: string };
}) {
  const me = await requireAuth();

  const today = new Date();
  const defaultFrom = new Date(today.getTime() - 29 * 86400000);
  const fromDate = searchParams.from ? new Date(`${searchParams.from}T00:00:00Z`) : defaultFrom;
  const toDate = searchParams.to ? new Date(`${searchParams.to}T00:00:00Z`) : today;
  const safeFrom = Number.isNaN(fromDate.getTime()) ? defaultFrom : fromDate;
  const safeTo = Number.isNaN(toDate.getTime()) ? today : toDate;

  const rangeStart = new Date(Date.UTC(safeFrom.getUTCFullYear(), safeFrom.getUTCMonth(), safeFrom.getUTCDate()));
  const rangeEndExclusive = new Date(Date.UTC(safeTo.getUTCFullYear(), safeTo.getUTCMonth(), safeTo.getUTCDate() + 1));

  const ids = await reportUserIds(me);
  const [series, offers, accounts, countries, devices] = await Promise.all([
    dailySeries(ids, rangeStart, rangeEndExclusive),
    offerReport(ids, rangeStart, rangeEndExclusive),
    accountReport(ids, rangeStart, rangeEndExclusive),
    geoReport(ids, rangeStart, rangeEndExclusive),
    deviceReport(ids, rangeStart, rangeEndExclusive),
  ]);

  const clicks = series.reduce((s, p) => s + p.clicks, 0);
  const conversions = series.reduce((s, p) => s + p.conversions, 0);
  const earnings = series.reduce((s, p) => s + p.earnings, 0);
  const fromParam = isoDay(safeFrom);
  const toParam = isoDay(safeTo);

  const csvBase = `/api/reports?format=csv&from=${fromParam}&to=${toParam}&type=`;
  const canExport = can(me.role, "reports.export");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Reports</h1>
          <p className="text-sm text-text-secondary mt-1">
            Real aggregated data for your scope from {fromParam} to {toParam}.
          </p>
        </div>
        <form className="flex flex-wrap items-end gap-2" action="/reports">
          <div>
            <label className="label">From</label>
            <input type="date" name="from" defaultValue={fromParam} className="input" />
          </div>
          <div>
            <label className="label">To</label>
            <input type="date" name="to" defaultValue={toParam} className="input" />
          </div>
          <button className="btn-primary" type="submit">
            Apply
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Clicks" value={formatNumber(clicks)} hint="Valid traffic only" icon={<MousePointerClick size={18} />} />
        <StatCard label="Conversions" value={formatNumber(conversions)} hint={clicks ? `${((conversions / clicks) * 100).toFixed(2)}% CR` : "No traffic yet"} icon={<Receipt size={18} />} />
        <StatCard label="Approved earnings" value={formatMoney(earnings)} hint="In selected range" icon={<Wallet size={18} />} />
      </div>

      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold">Daily performance</h2>
          {canExport && (
            <a href={`${csvBase}daily`} className="btn-secondary text-xs py-1.5 px-3">
              <Download size={14} /> CSV
            </a>
          )}
        </div>
        <TrendChart points={series} metric="clicks" kind="bar" />
        <div className="mt-6">
          <TrendChart points={series} metric="conversions" kind="line" />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="card p-0 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h2 className="font-semibold">By offer</h2>
            {canExport && (
              <a href={`${csvBase}offers`} className="text-xs text-primary inline-flex items-center gap-1">
                <Download size={12} /> CSV
              </a>
            )}
          </div>
          {offers.length === 0 ? (
            <EmptyState title="No offer data in range" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#fafafa] text-text-secondary">
                  <tr>
                    <th className="text-left px-5 py-2.5 font-medium">Offer</th>
                    <th className="text-right px-5 py-2.5 font-medium">Clicks</th>
                    <th className="text-right px-5 py-2.5 font-medium">Conversions</th>
                    <th className="text-right px-5 py-2.5 font-medium">Earnings</th>
                  </tr>
                </thead>
                <tbody>
                  {offers.map((o) => (
                    <tr key={o.offerId} className="border-t border-border">
                      <td className="px-5 py-2.5 font-medium">
                        <Link href={`/offers/${o.offerId}`} className="text-primary">
                          {o.offerName}
                        </Link>
                      </td>
                      <td className="px-5 py-2.5 text-right">{formatNumber(o.clicks)}</td>
                      <td className="px-5 py-2.5 text-right">{formatNumber(o.conversions)}</td>
                      <td className="px-5 py-2.5 text-right">{formatMoney(o.earnings, o.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card p-0 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h2 className="font-semibold">By account</h2>
            {canExport && (
              <a href={`${csvBase}accounts`} className="text-xs text-primary inline-flex items-center gap-1">
                <Download size={12} /> CSV
              </a>
            )}
          </div>
          {accounts.length === 0 ? (
            <EmptyState title="No account data in range" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#fafafa] text-text-secondary">
                  <tr>
                    <th className="text-left px-5 py-2.5 font-medium">Account</th>
                    <th className="text-right px-5 py-2.5 font-medium">Clicks</th>
                    <th className="text-right px-5 py-2.5 font-medium">Conversions</th>
                    <th className="text-right px-5 py-2.5 font-medium">Earnings</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.slice(0, 15).map((a) => (
                    <tr key={a.userId} className="border-t border-border">
                      <td className="px-5 py-2.5">
                        <Link href={`/accounts/${a.userId}`} className="text-primary font-medium">
                          {a.name}
                        </Link>
                        <span className="text-xs text-text-secondary capitalize ml-1">({a.role})</span>
                      </td>
                      <td className="px-5 py-2.5 text-right">{formatNumber(a.clicks)}</td>
                      <td className="px-5 py-2.5 text-right">{formatNumber(a.conversions)}</td>
                      <td className="px-5 py-2.5 text-right">{formatMoney(a.earnings)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Countries</h2>
            {canExport && (
              <a href={`${csvBase}countries`} className="text-xs text-primary inline-flex items-center gap-1">
                <Download size={12} /> CSV
              </a>
            )}
          </div>
          {countries.length === 0 ? (
            <p className="text-sm text-text-secondary py-6 text-center">No geo data yet.</p>
          ) : (
            <div className="space-y-2">
              {countries.slice(0, 10).map((c) => {
                const max = Math.max(1, ...countries.map((x) => x.clicks));
                return (
                  <div key={c.country}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium">{c.country}</span>
                      <span className="text-text-secondary">
                        {formatNumber(c.clicks)} clicks · {formatNumber(c.conversions)} conv
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#f0f0f2]">
                      <div className="h-1.5 rounded-full bg-primary" style={{ width: `${(c.clicks / max) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Devices</h2>
            {canExport && (
              <a href={`${csvBase}devices`} className="text-xs text-primary inline-flex items-center gap-1">
                <Download size={12} /> CSV
              </a>
            )}
          </div>
          {devices.length === 0 ? (
            <p className="text-sm text-text-secondary py-6 text-center">No device data yet.</p>
          ) : (
            <div className="space-y-2">
              {devices.map((d) => {
                const max = Math.max(1, ...devices.map((x) => x.clicks));
                return (
                  <div key={d.device}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium capitalize">{d.device}</span>
                      <span className="text-text-secondary">{formatNumber(d.clicks)} clicks</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#f0f0f2]">
                      <div className="h-1.5 rounded-full bg-primary/70" style={{ width: `${(d.clicks / max) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
