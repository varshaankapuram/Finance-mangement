import { Icon } from './Icons.jsx';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'transactions', label: 'Transactions', icon: 'transactions' },
  { id: 'budgets', label: 'Budgets', icon: 'budgets' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

export function Sidebar({ active, onSelect, storageMode, apiDriver, open, onClose }) {
  return (
    <>
      {open && <div className="sidebar-scrim" onClick={onClose} />}
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Main navigation">
        <div className="brand">
          <div className="brand-mark"><Icon name="wallet" size={20} /></div>
          <div className="brand-text">
            <strong>FinTrack</strong>
            <span>Personal finance</span>
          </div>
          <button type="button" className="icon-btn mobile-only sidebar-close" onClick={onClose} aria-label="Close navigation">
            <Icon name="close" size={18} />
          </button>
        </div>

        <nav className="nav">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${active === item.id ? 'active' : ''}`}
              onClick={() => { onSelect(item.id); onClose(); }}
              aria-current={active === item.id ? 'page' : undefined}
            >
              <Icon name={item.icon} size={18} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="storage-pill">
            <Icon name={storageMode === 'api' ? 'database' : 'wallet'} size={15} />
            <div>
              <strong>{storageMode === 'api' ? 'Server API' : 'Local storage'}</strong>
              <span>{storageMode === 'api' ? (apiDriver === 'mysql' ? 'MySQL connected' : 'JSON file store') : 'Saved on this device'}</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
