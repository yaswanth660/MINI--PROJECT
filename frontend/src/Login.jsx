import { useState } from 'react';
import {
  signInWithEmailAndPassword,
  getIdTokenResult,
  signOut
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { getFriendlyAuthError } from './constants';

const PORTAL_META = {
  Student: {
    title: 'Student Login',
    subtitle: 'Access your college complaint portal',
    badgeClass: 'portal-badge-student',
    badgeLabel: 'College Portal'
  },
  Public: {
    title: 'Public User Login',
    subtitle: 'Access your government complaint portal',
    badgeClass: 'portal-badge-public',
    badgeLabel: 'Public Portal'
  },
  'College Admin': {
    title: 'College Admin Login',
    subtitle: 'Manage and resolve student college complaints',
    badgeClass: 'portal-badge-college-admin',
    badgeLabel: 'College Administration'
  },
  'Government Admin': {
    title: 'Government Admin Login',
    subtitle: 'Manage and resolve citizen government complaints',
    badgeClass: 'portal-badge-gov-admin',
    badgeLabel: 'Government Administration'
  },
  Admin: {
    title: 'Admin Login',
    subtitle: 'Authorized College & Government Administrators',
    badgeClass: 'portal-badge-gov-admin',
    badgeLabel: 'Administrator Access'
  }
};

function Login({ role, initialMessage, onBack, onLogin, onRegister, onClearMessage }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const meta = PORTAL_META[role] || PORTAL_META.Student;
  const isAdminPortal =
    role === 'Admin' ||
    role === 'College Admin' ||
    role === 'Government Admin';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (onClearMessage) onClearMessage();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both email address and password.');
      return;
    }

    try {
      setLoading(true);

      const userCredential = await signInWithEmailAndPassword(
        auth,
        trimmedEmail,
        password
      );

      const user = userCredential.user;

      // Verify admin using Firebase Custom Claims (force-refresh token)
      if (isAdminPortal) {
        const tokenResult = await getIdTokenResult(user, true);
        const claimRole = tokenResult.claims?.role;
        const claimAdminType = tokenResult.claims?.adminType;

        if (
          claimRole !== 'Admin' ||
          !['College', 'Government'].includes(claimAdminType)
        ) {
          throw new Error(
            'This account does not have administrator permissions.'
          );
        }

        if (role === 'College Admin' && claimAdminType !== 'College') {
          throw new Error(
            'This account is not a College Admin account. Please use the Government Admin portal.'
          );
        }

        if (role === 'Government Admin' && claimAdminType !== 'Government') {
          throw new Error(
            'This account is not a Government Admin account. Please use the College Admin portal.'
          );
        }

        onLogin({
          uid: user.uid,
          email: user.email,
          role: 'Admin',
          adminType: claimAdminType
        });

        return;
      }

      // Verify Student or Public user profile in Firestore
      const userDoc = await getDoc(doc(db, 'users', user.uid));

      if (!userDoc.exists()) {
        throw new Error(
          'User profile not found in the database. Please register first or contact support.'
        );
      }

      const userData = userDoc.data();

      if (userData.role !== role) {
        throw new Error(
          `This account is registered under the ${userData.role} portal, not the ${role} portal.`
        );
      }

      onLogin({
        uid: user.uid,
        role: userData.role,
        name: userData.name || '',
        email: user.email,
        identity: userData.identity || '',
        mobile: userData.mobile || (userData.role === 'Public' ? userData.identity || '' : '')
      });
    } catch (err) {
      console.error('Login error:', err);

      if (auth.currentUser) {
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
          <span className={`portal-badge ${meta.badgeClass}`}>
            {meta.badgeLabel}
          </span>
          <h1>{meta.title}</h1>
          <p className="auth-subtitle">{meta.subtitle}</p>
        </div>

        {initialMessage && (
          <div className="alert alert-success" role="status">
            {initialMessage}
          </div>
        )}

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <div className="form-field">
            <label htmlFor="login-email">Email Address</label>
            <input
              id="login-email"
              type="email"
              placeholder="Enter registered email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? 'Signing in...' : 'Login'}
          </button>
        </form>

        {!isAdminPortal && (
          <p className="auth-switch">
            New user?{' '}
            <button
              className="link-button"
              type="button"
              onClick={onRegister}
            >
              Register here
            </button>
          </p>
        )}

        {isAdminPortal && (
          <p className="auth-note">
            Admin accounts require authorized Firebase Custom Claims.
          </p>
        )}

        <button
          className="btn btn-ghost btn-block"
          type="button"
          onClick={onBack}
        >
          ← Back to Home
        </button>
      </div>
    </div>
  );
}

export default Login;
