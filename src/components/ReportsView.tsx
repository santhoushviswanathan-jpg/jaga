import React, { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { ReportResponse, ReportType } from '../types/meditrack.ts';
import { AlertBanner, TableSkeleton } from './UiPrimitives.tsx';

const REPORT_OPTIONS: Array<{ value: ReportType; label: string }> = [
  { value: 'total_inventory', label: 'Total Medicine Inventory' },
  { value: 'batch_wise', label: 'Batch-Wise Inventory' },
  { value: 'expired', label: 'Expired Medicines' },
  { value: 'near_expiry', label: 'Near-Expiry Medicines' },
  { value: 'low_stock', label: 'Low-Stock & Out-of-Stock' },
  { value: 'supplier_wise', label: 'Supplier-Wise Inventory' },
];

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function ReportsView() {
  const [reportType, setReportType] = useState<ReportType>('total_inventory');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchReport = async (type = reportType, from = dateFrom, to = dateTo) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({ type });
      if (from) qs.set('dateFrom', from);
      if (to) qs.set('dateTo', to);
      const res = await authFetch(`/api/reports?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate report.');
      setReport(data);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Failed to generate report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [reportType]);

  const handleExportCsv = () => {
    if (!report) return;
    const header = report.columns.map((c) => escapeCsvCell(c.label)).join(',');
    const body = report.rows
      .map((row) =>
        report.columns.map((c) => escapeCsvCell(row[c.key] ?? '')).join(','),
      )
      .join('\n');
    const csvContent = `${header}\n${body}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `meditrack_${report.reportType}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      {errorMsg && (
        <AlertBanner
          type="error"
          message={errorMsg}
          onDismiss={() => setErrorMsg(null)}
        />
      )}

      {/* Controls Bar (hidden when printing) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Report Type
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            >
              {REPORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              From Date
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              To Date
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fetchReport(reportType, dateFrom, dateTo)}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Generate Report
          </button>
          <button
            type="button"
            disabled={!report || report.rows.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {loading || !report ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <div className="print-only-container bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">{report.title}</h2>
              <p className="mt-1 text-xs text-slate-500">
                Generated on{' '}
                <span className="font-mono">
                  {report.generatedAt.replace('T', ' ').slice(0, 19)} UTC
                </span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>Prepared by {report.generatedBy}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-6">
              {report.summary.map((s) => (
                <div key={s.label}>
                  <div className="text-xs text-slate-500">{s.label}</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {typeof s.value === 'number' ? s.value.toLocaleString() : s.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {report.rows.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No matching records for this report and date selection.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    {report.columns.map((col) => (
                      <th
                        key={col.key}
                        className={`py-3 px-4 ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {report.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50/50">
                      {report.columns.map((col) => {
                        const val = row[col.key] ?? '';
                        const isNumeric = col.align === 'right';
                        return (
                          <td
                            key={col.key}
                            className={`py-3 px-4 text-xs ${
                              isNumeric
                                ? 'text-right font-mono tabular-nums font-medium text-slate-900'
                                : 'text-slate-700'
                            }`}
                          >
                            {typeof val === 'number' ? val.toLocaleString() : val}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
