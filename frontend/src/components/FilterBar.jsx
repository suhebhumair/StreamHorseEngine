export default function FilterBar({ filters, onChange }) {
  const update = (key) => (e) => onChange({ ...filters, [key]: e.target.value });
  return (
    <div className="filter-bar">
      <input type="text" placeholder="Search by name or email…" value={filters.search || ''} onChange={update('search')} className="filter-input" />
      <input type="text" placeholder="Country" value={filters.country || ''} onChange={update('country')} className="filter-input" />
      <input type="text" placeholder="State" value={filters.state || ''} onChange={update('state')} className="filter-input" />
      <input type="text" placeholder="Discipline (e.g. Western)" value={filters.discipline || ''} onChange={update('discipline')} className="filter-input" />
      <select value={filters.sort || 'total_followers'} onChange={update('sort')} className="filter-select">
        <option value="total_followers">Sort: Total followers</option>
        <option value="name">Sort: Name</option>
        <option value="country">Sort: Country</option>
      </select>
      <select value={filters.order || 'desc'} onChange={update('order')} className="filter-select">
        <option value="desc">Descending</option>
        <option value="asc">Ascending</option>
      </select>
    </div>
  );
}
