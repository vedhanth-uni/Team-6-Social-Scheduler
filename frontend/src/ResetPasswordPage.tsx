import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { supabase } from './api files/supabaseClient';
import './LoginPage.css';

function ResetPasswordPage() {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [hasSession, setHasSession] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function checkSession() {
      const { data, error } = await supabase.auth.getSession();

      if (error || !data.session) {
        setMessage('This password reset link is invalid or has expired. Please request another one.');
      } else {
        setHasSession(true);
      }

      setCheckingSession(false);
    }

    checkSession();
  }, []);

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      setMessage('Passwords do not match.');
      return;
    }

    setLoading(true);
    setMessage('');

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    setLoading(false);

    if (error) {
      console.error('Password update failed:', error.message);
      setMessage('Could not update password: ' + error.message);
      return;
    }

    setHasSession(false);
    setMessage('Your password has been successfully reset! You can now log in with your new password.');
  }

  if (checkingSession) {
    return <p>Verifying password reset link...</p>;
  }

  return (
    <main className="login-page">
      <div className="logo-container">
        <img src="/logo_small.svg" className="human-logo" />
        <div className="green-logo-wrapper">
          <img src="/green_logo.svg" className="green-logo" />
          <p className="logo-text">social <br /> calendar</p>
        </div>
      </div>

      <section className="login-container">
        <h2 className="login-subtitle">Reset Password</h2>

        <p className="reset-instructions">
          {message || 'Enter your new password below.'}
        </p>

        {hasSession && (
          <form className="login-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="new-password">New Password</label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="confirm-password">Confirm Password</label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>

            <button
              type="submit"
              className="signup-button"
              disabled={loading}
            >
              {loading ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}

        {!hasSession && (
          <Link to="/" className="link">
            Return to Login
          </Link>
        )}
      </section>
    </main>
  );
}

export default ResetPasswordPage;
