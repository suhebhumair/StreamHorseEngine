import { useEffect, useState, useCallback } from 'react';

export function useEntities(params) {
  const [entities, setEntities] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({ entity_count: 0, total_followers: 0, total_reach: 0, avg_followers: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams(
        Object.entries(params).filter(([, v]) => v !== '' && v != null)
      ).toString();

      const res = await fetch(`/api/entities?${query}`);
      if (!res.ok) throw new Error('Failed to load directory data');

      const data = await res.json();
      setEntities(data.entities);
      setTotal(data.total);
      setSummary(data.summary);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [JSON.stringify(params)]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { entities, total, summary, loading, error, refetch: fetchData };
}
