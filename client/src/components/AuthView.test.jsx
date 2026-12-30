import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AuthView } from './AuthView.jsx';

describe('AuthView', () => {
  it('submits login credentials', () => {
    const onLogin = vi.fn();
    render(<AuthView onLogin={onLogin} onRegister={vi.fn()} onUseLocal={vi.fn()} error="" busy={false} />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass123!' } });
    fireEvent.submit(document.querySelector('form'));

    expect(onLogin).toHaveBeenCalledWith({ email: 'alex@example.com', password: 'StrongPass123!' });
  });

  it('switches to create account mode and submits profile details', () => {
    const onRegister = vi.fn();
    render(<AuthView onLogin={vi.fn()} onRegister={onRegister} onUseLocal={vi.fn()} error="" busy={false} />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Create account' })[0]);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Alex' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass123!' } });
    fireEvent.submit(document.querySelector('form'));

    expect(onRegister).toHaveBeenCalledWith({
      name: 'Alex', email: 'alex@example.com', password: 'StrongPass123!',
    });
  });

  it('shows server errors and allows local-only mode', () => {
    const onUseLocal = vi.fn();
    render(<AuthView onLogin={vi.fn()} onRegister={vi.fn()} onUseLocal={onUseLocal} error="Invalid email or password." busy={false} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password.');
    fireEvent.click(screen.getByRole('button', { name: /local-only mode/i }));
    expect(onUseLocal).toHaveBeenCalledOnce();
  });
});
