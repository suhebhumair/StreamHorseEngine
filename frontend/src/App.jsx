import React, { useState, useEffect } from 'react';
import MetricCards from './components/MetricCards';
import DirectoryTable from './components/DirectoryTable';

const CATEGORIES = [
  'All',
  'Charity / Rescue',
  'Media / Magazine',
  'Sporting / Event',
  'Training / Horsemanship',
  'Creator / Influencer'
];

export default function App() {
  const [entities, setEntities] = useState([]);
  const [summary, setSummary] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState('total_followers');
  const [order, setOrder] = useState('desc');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ search, category, sort, order });
      const res = await fetch('http://localhost:5000/api/entities?' + q.toString());
      const data = await res.json();
      setEntities(data.entities || []);
      setSummary(data.summary || null);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [search, category, sort, order]);

  const handleSort = (field) => {
    if (sort === field) {
      setOrder(order === 'asc' ? 'desc' : 'asc');
    } else {
      setSort(field);
      setOrder('desc');
    }
  };

  const triggerSync = async () => {
    setSyncing(true);
    setStatusMessage('Syncing data from Google Sheet...');
    try {
      await fetch('http://localhost:5000/api/sync/manual', { method: 'POST' });
      await fetchData();
      setStatusMessage('Sync complete! Directory updated.');
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err) {
      alert('Sync failed: ' + err.message);
      setStatusMessage(null);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 p-6 md:p-10 font-sans">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            StreamHorse Creator Network
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Live Directory & Sales Enablement CRM · Read-only Ingestion
          </p>
        </div>
        <button
          onClick={triggerSync}
          disabled={syncing}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-sm font-semibold shadow-sm transition-all"
        >
          {syncing ? 'Syncing...' : 'Sync from Sheet'}
        </button>
      </header>

      {statusMessage && (
        <div className="mb-6 p-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-medium flex items-center justify-between">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="text-indigo-500 hover:text-indigo-700 font-bold ml-4">✕</button>
        </div>
      )}

      <MetricCards summary={summary} />

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-4 mb-6 items-center justify-between">
        <input
          type="text"
          placeholder="Search creators by name, discipline, or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full md:w-96 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-2 md:pb-0">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ' + (
                category === cat
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100'
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-20 text-center text-sm text-slate-400">Loading cohort...</div>
      ) : (
        <DirectoryTable entities={entities} sort={sort} order={order} onSort={handleSort} />
      )}
    </div>
  );
}
