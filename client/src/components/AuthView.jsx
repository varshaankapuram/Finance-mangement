import { useState } from 'react';
import { Icon } from './Icons.jsx';

export function AuthView({ onLogin, onRegister, onUseLocal, error, busy }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (mode === 'register') {
      await onRegister({ name: name.trim(), email: email.trim(), password });
    } else {
      await onLogin({ email: email.trim(), password });
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card card">
        <div className="auth-brand">
          <div className="brand-mark"><Icon name="wallet" size={22} /></div>
          <div>
            <h1>FinTrack</h1>
            <p>Sign in to sync your finances across devices.</p>
          </div>
        </div>

        <div className="segmented auth-tabs">
          <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Sign in</button>
          <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Create account</button>
        </div>

        <form className="form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="auth-name">Name</label>
              <input id="auth-name" type="text" maxLength="80" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" required />
            </div>
          )}
          <div className="field">
            <label htmlFor="auth-email">Email</label>
            <input id="auth-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
          </div>
          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <input id="auth-password" type="password" minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" required />
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="auth-note">
          Your transactions, budgets, and recurring rules are saved to your profile so you can sign in from any device.
        </p>

        <div className="auth-divider"><span>or</span></div>
        <button type="button" className="btn btn-secondary auth-local-btn" onClick={onUseLocal}>
          Use local-only mode on this device
        </button>
      </div>
    </div>
  );
}
