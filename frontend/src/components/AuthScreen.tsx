import { useState } from 'react';
import { Activity } from 'lucide-react';
import { api } from '../services/api';
import type { AuthResponse } from '../types/trading';

interface AuthScreenProps {
  onAuthenticated: (auth: AuthResponse) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [walletBalance, setWalletBalance] = useState('10000');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await api.login({ email: email.trim(), password });
        onAuthenticated(res);
      } else {
        const parsedDeposit = Number(walletBalance);
        const res = await api.register({
          email: email.trim(),
          password,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          walletBalance: Number.isFinite(parsedDeposit) && parsedDeposit > 0 ? parsedDeposit : 10000,
        });
        onAuthenticated(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div className="brand">
          <div className="brand-icon">
            <Activity size={18} strokeWidth={2.5} />
          </div>
          <span className="brand-name">FinPulse</span>
          <span className="brand-tag">Trading Terminal</span>
        </div>

        <h1>Real-time equity execution &amp; live portfolio analytics.</h1>
        <p>
          Connected directly to the FinPulse Spring Boot microservices mesh with WebSocket STOMP
          price feeds, Redis caching, Kafka event streaming, and instant wallet settlement.
        </p>

        <div className="hero-features">
          <div className="hero-feature">
            <strong>Live STOMP Stream</strong>
            <span>2-second simulated market ticks streamed over WebSocket + SockJS.</span>
          </div>
          <div className="hero-feature">
            <strong>Instant Order Routing</strong>
            <span>Buy &amp; sell execution across Market, User, and Order services.</span>
          </div>
          <div className="hero-feature">
            <strong>Event-Driven Holdings</strong>
            <span>Kafka-synchronized portfolio valuation and real-time P&amp;L.</span>
          </div>
          <div className="hero-feature">
            <strong>JWT Gateway Security</strong>
            <span>Signed Bearer authentication across all trading endpoints.</span>
          </div>
        </div>
      </div>

      <div className="auth-card">
        <div className="auth-tabs">
          <button
            type="button"
            className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            Create Account
          </button>
        </div>

        <form className="form-stack" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="form-row-2">
              <div>
                <label className="form-label">First Name</label>
                <input
                  className="form-input"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Alex"
                />
              </div>
              <div>
                <label className="form-label">Last Name</label>
                <input
                  className="form-input"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Morgan"
                />
              </div>
            </div>
          )}

          <div>
            <label className="form-label">Email Address</label>
            <input
              type="email"
              className="form-input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="trader@example.com"
            />
          </div>

          <div>
            <label className="form-label">Password (min 6 characters)</label>
            <input
              type="password"
              className="form-input"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="form-label">Initial Paper Wallet Deposit (USD)</label>
              <input
                type="number"
                min={100}
                step="0.01"
                className="form-input mono"
                value={walletBalance}
                onChange={(e) => setWalletBalance(e.target.value)}
              />
            </div>
          )}

          {error && <div className="error-box">{error}</div>}

          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting
              ? mode === 'login'
                ? 'Signing in...'
                : 'Creating account...'
              : mode === 'login'
                ? 'Enter Trading Terminal'
                : 'Create Trader Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
