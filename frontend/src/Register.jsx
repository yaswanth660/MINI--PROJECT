import { useState } from 'react';
import { createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';
import { getFriendlyAuthError } from './constants';

function Register({ role, onBack, onRegister }) {
  const [name, setName] = useState('');
  const [identity, setIdentity] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isPublic = role === 'Public';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedName = name.trim();
    const trimmedIdentity = identity.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }

    if (isPublic) {
      const digitsOnly = trimmedIdentity.replace(/\D/gu, '');
      if (digitsOnly.length < 10 || digitsOnly.length > 15) {
        setError('Please enter a valid mobile number (10 to 15 digits).');
        return;
      }
    } else if (!trimmedIdentity) {
      setError('Please enter your College ID.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must contain at least 6 characters.');
      return;
    }

    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    let authAccountCreated = false;

    try {
      setLoading(true);

      // Create Firebase Authentication account
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        trimmedEmail,
        password
      );
      authAccountCreated = true;

      const user = userCredential.user;

      // Save user profile in Firestore (keep `identity` for compatibility)
      const profilePayload = {
        uid: user.uid,
        name: trimmedName,
        email: trimmedEmail,
        role,
        identity: trimmedIdentity,
        createdAt: serverTimestamp()
      };

      if (isPublic) {
        profilePayload.mobile = trimmedIdentity;
      }

      await setDoc(doc(db, 'users', user.uid), profilePayload);

      // Sign out so user explicitly logs in cleanly through the portal login
      await signOut(auth);

      if (onRegister) {
        onRegister(
          {
            role,
            name: trimmedName,
            identity: trimmedIdentity,
            email: trimmedEmail
          },
          'Registration successful! Please log in with your email and password.'
        );
      }
    } catch (err) {
      console.error('Registration error:', err);
      if (authAccountCreated && auth.currentUser) {
        try {
          await signOut(auth);
        } catch (signOutErr) {
          console.error('Sign out cleanup error:', signOutErr);
        }
      }
      setError(getFriendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <span
            className={`portal-badge ${
              isPublic ? 'portal-badge-public' : 'portal-badge-student'
            }`}
          >
            {isPublic ? 'Public Portal' : 'College Portal'}
          </span>
          <h1>{role} Registration</h1>
          <p className="auth-subtitle">
            {isPublic
              ? 'Create your citizen account to submit and track government complaints'
              : 'Create your student account to submit and track college complaints'}
          </p>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <div className="form-field">
            <label htmlFor="reg-name">Full Name</label>
            <input
              id="reg-name"
              type="text"
              placeholder="Enter your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-identity">
              {isPublic ? 'Mobile Number' : 'College ID'}
            </label>
            <input
              id="reg-identity"
              type={isPublic ? 'tel' : 'text'}
              placeholder={
                isPublic
                  ? 'Enter 10-digit mobile number'
                  : 'Enter your College ID'
              }
              value={identity}
              onChange={(e) => setIdentity(e.target.value)}
              autoComplete={isPublic ? 'tel' : 'off'}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-email">Email Address</label>
            <input
              id="reg-email"
              type="email"
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-password">Password</label>
            <input
              id="reg-password"
              type="password"
              placeholder="Create password (min. 6 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-confirm">Confirm Password</label>
            <input
              id="reg-confirm"
              type="password"
              placeholder="Confirm your password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? 'Creating Account...' : 'Register'}
          </button>
        </form>

        <button
          className="btn btn-ghost btn-block"
          type="button"
          onClick={onBack}
        >
          ← Back to Login
        </button>
      </div>
    </div>
  );
}

export default Register;
