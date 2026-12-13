import React, { useCallback, useEffect, useState } from 'react';
import {
  Database,
  Upload,
  Search,
  Trash2,
  Cloud,
  CheckCircle2,
  FileSpreadsheet,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { WorkflowScreenLayout } from '../components/WorkflowScreenLayout';
import { useAuth } from '../context/AuthContext';
import { useCloudSync } from '../context/CloudSyncContext';
import { formatMessage, getCopy } from '../i18n/translations';
import { apiFetch } from '../lib/api';
import type { OrderRecord, ShgDatasetRowRecord, ShgDatasetSummary } from '../types';

export function DatasetsPage() {
  const { user, group, language } = useAuth();
  const copy = getCopy(language);
  const d = copy.datasets;
  const {
    cloudUser,
    cloudDatasets,
    cloudOrders,
    syncBusy,
    cloudError,
    signInCloud,
    signOutCloud,
    syncDatasetToCloud,
    syncOrdersToCloud,
  } = useCloudSync();

  const [datasets, setDatasets] = useState<ShgDatasetSummary[]>([]);
  const [totals, setTotals] = useState({
    datasetCount: 0,
    totalRows: 0,
    totalShgs: 0,
    totalMembers: 0,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDataset, setSelectedDataset] = useState<ShgDatasetSummary | null>(null);
  const [rows, setRows] = useState<ShgDatasetRowRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Paste CSV/JSON modal or toggle
  const [showPaste, setShowPaste] = useState(false);
  const [pasteName, setPasteName] = useState('');
  const [pasteContent, setPasteContent] = useState('');

  const loadDatasets = useCallback(async () => {
    try {
      const data = await apiFetch<{
        datasets: ShgDatasetSummary[];
        totals: { datasetCount: number; totalRows: number; totalShgs: number; totalMembers: number };
      }>('/api/datasets');
      setDatasets(data.datasets);
      setTotals(data.totals);
      if (data.datasets.length > 0 && !selectedId) {
        setSelectedId(data.datasets[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load datasets.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  const loadRows = useCallback(async (datasetId: string, q: string) => {
    try {
      const data = await apiFetch<{
        dataset: ShgDatasetSummary;
        rows: ShgDatasetRowRecord[];
      }>(`/api/datasets/${encodeURIComponent(datasetId)}?q=${encodeURIComponent(q)}&limit=100`);
      setSelectedDataset(data.dataset);
      setRows(data.rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dataset records.');
    }
  }, []);

  useEffect(() => {
    void loadDatasets();
  }, [loadDatasets]);

  useEffect(() => {
    if (selectedId) {
      void loadRows(selectedId, searchQuery);
    } else {
      setSelectedDataset(null);
      setRows([]);
    }
  }, [selectedId, searchQuery, loadRows]);

  const importParsedPayload = async (params: {
    name: string;
    sourceFileName: string;
    csvText?: string;
    jsonData?: unknown;
  }) => {
    const res = await apiFetch<{
      dataset: ShgDatasetSummary;
      previewRows: ShgDatasetRowRecord[];
    }>('/api/datasets/import', {
      method: 'POST',
      body: JSON.stringify(params),
    });

    if (cloudUser) {
      await syncDatasetToCloud(res.dataset, res.previewRows);
    }
    return res.dataset;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setImporting(true);
    setError(null);
    setNotice(null);

    try {
      let lastImportedId: string | null = null;
      let importedCount = 0;

      for (const file of Array.from(files)) {
        const text = await file.text();
        const isJson = file.name.toLowerCase().endsWith('.json');
        const created = await importParsedPayload({
          name: file.name.replace(/\.(csv|json)$/i, ''),
          sourceFileName: file.name,
          csvText: isJson ? undefined : text,
          jsonData: isJson ? JSON.parse(text) : undefined,
        });
        lastImportedId = created.id;
        importedCount++;
      }

      await loadDatasets();
      if (lastImportedId) {
        setSelectedId(lastImportedId);
      }
      setNotice(
        formatMessage(d.savedLocallyNotice, {
          count: importedCount,
          cloudSuffix: cloudUser ? d.andSyncedCloud : '',
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import selected file(s).');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handlePasteImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteContent.trim()) return;
    setImporting(true);
    setError(null);
    setNotice(null);

    try {
      const trimmed = pasteContent.trim();
      const isJson = trimmed.startsWith('[') || trimmed.startsWith('{');
      const created = await importParsedPayload({
        name: pasteName.trim() || 'Custom SHG Dataset',
        sourceFileName: isJson ? 'pasted_dataset.json' : 'pasted_dataset.csv',
        csvText: isJson ? undefined : trimmed,
        jsonData: isJson ? JSON.parse(trimmed) : undefined,
      });
      setPasteName('');
      setPasteContent('');
      setShowPaste(false);
      await loadDatasets();
      setSelectedId(created.id);
      setNotice(
        formatMessage(d.importedNotice, {
          name: created.name,
          rows: created.rowCount,
          cloudSuffix: cloudUser ? d.andSyncedCloud : '',
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid CSV or JSON content.');
    } finally {
      setImporting(false);
    }
  };

  const handleSyncAllToCloud = async () => {
    setError(null);
    setNotice(null);
    try {
      let activeCloudUser = cloudUser;
      if (!activeCloudUser) {
        const res = await signInCloud();
        activeCloudUser = res.user;
      }
      if (!activeCloudUser) return;

      // Sync active orders
      const ordersRes = await apiFetch<{ orders: OrderRecord[] }>('/api/orders');
      await syncOrdersToCloud(ordersRes.orders, group?.name || 'Saraswati Mahila SHG');

      // Sync currently selected dataset (or all datasets metadata + rows)
      for (const ds of datasets) {
        const dsData = await apiFetch<{
          dataset: ShgDatasetSummary;
          rows: ShgDatasetRowRecord[];
        }>(`/api/datasets/${encodeURIComponent(ds.id)}?limit=100`);
        await syncDatasetToCloud(dsData.dataset, dsData.rows);
      }

      setNotice(
        formatMessage(d.syncedAllNotice, {
          datasets: datasets.length,
          orders: ordersRes.orders.length,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cloud sync failed.');
    }
  };

  const handleDeleteDataset = async (datasetId: string) => {
    setError(null);
    try {
      await apiFetch(`/api/datasets/${encodeURIComponent(datasetId)}`, { method: 'DELETE' });
      const next = datasets.filter((d) => d.id !== datasetId);
      setDatasets(next);
      if (selectedId === datasetId) {
        setSelectedId(next[0]?.id ?? null);
      }
      await loadDatasets();
      setNotice(d.deletedNotice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete dataset.');
    }
  };

  return (
    <WorkflowScreenLayout
      pageTitle={d.pageTitle}
      pageSubtitle={d.pageSubtitle}
    >
      <div className="space-y-6">
        {/* Cloud Sync & CSV Upload Card */}
        <section className="bg-[#FFFCF7] rounded-3xl border border-[#075B62]/15 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#075B62]">
                <Cloud className="w-4 h-4" />
                <span>
                  {cloudUser
                    ? formatMessage(d.cloudConnected, { email: cloudUser.email || '' })
                    : d.connectCloudPrompt}
                </span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#124D52]">
                {d.uploadTitle}
              </h2>
              <p className="text-xs sm:text-sm text-[#777777]">
                {d.uploadDesc}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {user?.role === 'leader' && (
                <label className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#075B62] text-white text-xs sm:text-sm font-semibold hover:bg-[#124D52] transition-colors inline-flex items-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{importing ? d.importing : d.uploadBtn}</span>
                  <input
                    type="file"
                    accept=".csv,.json,text/csv,application/json"
                    multiple
                    onChange={handleFileUpload}
                    disabled={importing}
                    className="sr-only"
                  />
                </label>
              )}

              {user?.role === 'leader' && (
                <button
                  type="button"
                  onClick={() => setShowPaste(!showPaste)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#075B62]/25 bg-white text-[#124D52] text-xs sm:text-sm font-semibold hover:bg-[#E9E3F5]/45 transition-colors"
                >
                  {showPaste ? d.closePaste : d.pasteBtn}
                </button>
              )}

              {cloudUser ? (
                <>
                  <button
                    type="button"
                    onClick={handleSyncAllToCloud}
                    disabled={syncBusy}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#E9E3F5] text-[#124D52] text-xs sm:text-sm font-semibold hover:bg-[#E9E3F5]/80 inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncBusy ? 'animate-spin' : ''}`} />
                    <span>{syncBusy ? d.syncing : d.syncNow}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => signOutCloud()}
                    aria-label={d.signOutCloud}
                    className="min-h-[44px] px-3 py-2.5 rounded-xl border border-[#075B62]/20 bg-white text-[#777777] hover:text-[#124D52] inline-flex items-center gap-1 text-xs font-semibold"
                  >
                    <LogOut className="w-4 h-4" />
                    <span className="hidden sm:inline">{d.signOutCloud}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleSyncAllToCloud}
                  disabled={syncBusy}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border-2 border-[#075B62] bg-white text-[#075B62] text-xs sm:text-sm font-bold hover:bg-[#E9E3F5]/40 inline-flex items-center gap-2 transition-colors"
                >
                  <Cloud className="w-4 h-4" />
                  <span>{syncBusy ? d.connecting : d.connectCloudSync}</span>
                </button>
              )}
            </div>
          </div>

          {showPaste && (
            <form onSubmit={handlePasteImport} className="pt-4 border-t border-[#075B62]/10 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={pasteName}
                  onChange={(e) => setPasteName(e.target.value)}
                  placeholder={d.pasteNamePlaceholder}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#075B62]/20 bg-white text-sm"
                />
              </div>
              <textarea
                rows={5}
                value={pasteContent}
                onChange={(e) => setPasteContent(e.target.value)}
                placeholder={d.pasteContentPlaceholder}
                className="w-full p-3.5 rounded-xl border border-[#075B62]/20 bg-white text-xs font-mono"
              />
              <button
                type="submit"
                disabled={importing || !pasteContent.trim()}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#075B62] text-white text-sm font-semibold disabled:opacity-50"
              >
                {d.importPasted}
              </button>
            </form>
          )}

          {notice && (
            <div className="p-3.5 rounded-xl bg-[#DCEFE3] border border-[#075B62]/15 text-xs sm:text-sm font-medium text-[#14532D] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {(error || cloudError) && (
            <div className="p-3.5 rounded-xl bg-[#D9534F]/10 border border-[#D9534F]/25 text-xs sm:text-sm text-[#991B1B]">
              {error || cloudError}
            </div>
          )}
        </section>

        {/* Summary KPI Row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl border border-[#075B62]/12 p-4">
            <div className="text-xs text-[#777777] font-medium">{d.kpiDatasets}</div>
            <div className="font-display text-2xl font-bold text-[#124D52] font-mono-num mt-1">
              {totals.datasetCount}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#075B62]/12 p-4">
            <div className="text-xs text-[#777777] font-medium">{d.kpiRecords}</div>
            <div className="font-display text-2xl font-bold text-[#124D52] font-mono-num mt-1">
              {totals.totalRows.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#075B62]/12 p-4">
            <div className="text-xs text-[#777777] font-medium">{d.kpiShgs}</div>
            <div className="font-display text-2xl font-bold text-[#075B62] font-mono-num mt-1">
              {totals.totalShgs.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#075B62]/12 p-4">
            <div className="text-xs text-[#777777] font-medium">{d.kpiMembers}</div>
            <div className="font-display text-2xl font-bold text-[#8274A8] font-mono-num mt-1">
              {totals.totalMembers.toLocaleString('en-IN')}
            </div>
          </div>
        </section>

        {/* Saved Datasets List & Table */}
        <section className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Dataset Selector Sidebar */}
          <div className="lg:col-span-4 space-y-3">
            <h3 className="font-display text-base font-bold text-[#124D52] flex items-center gap-2">
              <Database className="w-4 h-4 text-[#075B62]" />
              <span>{d.loadedDatasets}</span>
            </h3>

            {loading ? (
              <div className="p-6 bg-white rounded-2xl border border-[#075B62]/12 text-xs text-[#777777]">
                {d.loadingDatasets}
              </div>
            ) : datasets.length === 0 ? (
              <div className="p-6 bg-white rounded-2xl border border-[#075B62]/12 text-xs text-[#777777]">
                {d.noDatasets}
              </div>
            ) : (
              <div className="space-y-2.5">
                {datasets.map((ds) => {
                  const active = ds.id === selectedId;
                  const synced = cloudDatasets.some((c) => c.id === ds.id);
                  return (
                    <div
                      key={ds.id}
                      className={`rounded-2xl border p-4 transition-colors ${
                        active
                          ? 'bg-[#075B62] text-white border-[#075B62]'
                          : 'bg-white text-[#124D52] border-[#075B62]/15 hover:border-[#075B62]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedId(ds.id)}
                          className="text-left min-w-0 flex-1"
                        >
                          <div className="flex items-center gap-2">
                            <FileSpreadsheet className="w-4 h-4 shrink-0 opacity-85" />
                            <span className="font-display text-sm font-bold truncate">
                              {ds.name}
                            </span>
                          </div>
                          <div
                            className={`text-[11px] mt-1 truncate ${
                              active ? 'text-white/80' : 'text-[#777777]'
                            }`}
                          >
                            {ds.sourceFileName} · {ds.rowCount.toLocaleString('en-IN')} {d.rows}
                          </div>
                          {(ds.totalShgs > 0 || ds.totalMembers > 0) && (
                            <div
                              className={`text-[11px] font-mono-num mt-1 ${
                                active ? 'text-white/90' : 'text-[#8274A8]'
                              }`}
                            >
                              {ds.totalShgs.toLocaleString('en-IN')} {d.shgs} ·{' '}
                              {ds.totalMembers.toLocaleString('en-IN')} {d.members}
                            </div>
                          )}
                          {synced && (
                            <div
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold mt-1.5 ${
                                active ? 'text-[#DCEFE3]' : 'text-[#14532D]'
                              }`}
                            >
                              <Cloud className="w-3 h-3" />
                              <span>{d.syncedToCloud}</span>
                            </div>
                          )}
                        </button>

                        {user?.role === 'leader' &&
                          !['DS-RS-253-A71', 'DS-SAMPLE-ORDER-DEMO', 'DS-WORKED-EXAMPLE'].includes(ds.id) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteDataset(ds.id)}
                            aria-label={`Delete ${ds.name}`}
                            className={`p-2 rounded-lg shrink-0 ${
                              active
                                ? 'text-white/80 hover:bg-white/15'
                                : 'text-[#777777] hover:text-[#991B1B]'
                            }`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {cloudUser && cloudOrders.length > 0 && (
              <div className="bg-white rounded-2xl border border-[#075B62]/15 p-4 space-y-2">
                <div className="text-xs font-bold text-[#124D52] flex items-center gap-1.5">
                  <Cloud className="w-4 h-4 text-[#075B62]" />
                  <span>{formatMessage(d.cloudSyncedOrders, { count: cloudOrders.length })}</span>
                </div>
                <div className="divide-y divide-[#075B62]/10 text-xs">
                  {cloudOrders.slice(0, 5).map((o) => (
                    <div key={o.orderId} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#124D52] truncate">{o.productName}</div>
                        <div className="text-[11px] text-[#777777] font-mono-num">
                          {o.orderId} · {formatMessage(d.donePct, { pct: o.completionPct })}
                        </div>
                      </div>
                      <span className="font-mono-num font-bold text-[#075B62] shrink-0">
                        ₹{o.totalPayoutInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Dataset Rows Explorer */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-[#075B62]/15 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[#124D52] truncate">
                  {selectedDataset ? selectedDataset.name : d.selectDataset}
                </h3>
                {selectedDataset && (
                  <p className="text-xs text-[#777777]">
                    {formatMessage(d.showingRecords, {
                      shown: rows.length,
                      total: selectedDataset.rowCount.toLocaleString('en-IN'),
                    })}
                  </p>
                )}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={d.filterPlaceholder}
                  aria-label={d.filterPlaceholder}
                  className="w-full min-h-[42px] pl-9 pr-3 py-1.5 rounded-xl border border-[#075B62]/20 bg-[#FFF8EF]/60 text-xs"
                />
              </div>
            </div>

            {selectedDataset && rows.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#075B62]/15 text-[#777777]">
                      {selectedDataset.columns.slice(0, 7).map((col) => (
                        <th key={col} className="py-2.5 pr-4 font-semibold whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#075B62]/10">
                    {rows.map((r) => (
                      <tr key={r.id} className="hover:bg-[#FFF8EF]/60">
                        {selectedDataset.columns.slice(0, 7).map((col) => (
                          <td key={col} className="py-2.5 pr-4 text-[#252525] whitespace-nowrap">
                            {r.raw[col] ?? '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-[#777777]">
                {selectedDataset ? d.noMatchingRows : d.uploadOrSelect}
              </div>
            )}
          </div>
        </section>
      </div>
    </WorkflowScreenLayout>
  );
}
