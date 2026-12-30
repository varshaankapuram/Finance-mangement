import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TransactionsView } from './TransactionsView.jsx';

const transactions = [
  { id: '1', type: 'income', amount: 5000, category: 'Salary', date: '2026-12-01', note: 'Monthly salary' },
  { id: '2', type: 'expense', amount: 120, category: 'Groceries', date: '2026-12-03', note: 'Market' },
];
const categories = [
  { name: 'Salary', type: 'income', color: '#10b981' },
  { name: 'Groceries', type: 'expense', color: '#f59e0b' },
];

describe('TransactionsView', () => {
  it('filters transactions by search query and type', () => {
    const props = {
      transactions, categories, currency: 'USD',
      onAdd: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn(),
      onExportCSV: vi.fn(), onImportCSV: vi.fn(),
    };
    render(<TransactionsView {...props} />);
    expect(screen.getByText('2 of 2 transactions')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search transactions'), { target: { value: 'market' } });
    expect(screen.getByText('1 of 2 transactions')).toBeInTheDocument();
    expect(screen.queryByText('Monthly salary')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search transactions'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Filter by type'), { target: { value: 'income' } });
    expect(screen.getByText('1 of 2 transactions')).toBeInTheDocument();
    expect(screen.getByText('Monthly salary')).toBeInTheDocument();
  });
});
