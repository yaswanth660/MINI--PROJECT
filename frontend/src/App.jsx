import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getIdTokenResult,
  onAuthStateChanged,
  signOut
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';

import { auth, db } from './firebase';
import {
  COLLEGE_CATEGORIES,
  COMPLAINT_STATUSES,
  formatDateTime,
  getFriendlyAuthError,
  getStatusCounts
} from './constants';
import Login from './Login';
import Register from './Register';
import StatusBadge from './components/StatusBadge';
import StatusTimeline from './components/StatusTimeline';
import PublicPortal from './components/PublicPortal';
import GovernmentAdminDashboard from './components/GovernmentAdminDashboard';
import './App.css';

function App() {
  const [page, setPage] = useState('home');
  const [role, setRole] = useState('');
  const [loggedUser, setLoggedUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [authChecking, setAuthChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [loginMessage, setLoginMessage] = useState('');

  // Student complaint form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');

  // College admin feedback state
  const [collegeAdminFeedback, setCollegeAdminFeedback] = useState(null);

  const initialCheckDoneRef = useRef(false);

  const openLogin = (userRole) => {
    setRole(userRole);
    setLoginMessage('');
    setError('');
    setPage('login');
  };

  const handleLogin = (details) => {
    setLoggedUser(details);
    setProfile(null);
    setComplaints([]);
    setError('');
    setNotice(null);
    setCollegeAdminFeedback(null);
    setLoginMessage('');
    setPage('dashboard');
  };

  // Restore existing Firebase Auth session once on app load/refresh
  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      // Only perform automatic routing during the initial session restoration
      // so explicit Login/Register flows control navigation without races.
      if (!active || initialCheckDoneRef.current) return;
      initialCheckDoneRef.current = true;

      if (!firebaseUser) {
        if (active) setAuthChecking(false);
        return;
      }

      try {
        const tokenResult = await getIdTokenResult(firebaseUser, false);
        const claimRole = tokenResult.claims?.role;
        const claimAdminType = tokenResult.claims?.adminType;

        if (!active) return;

        if (
          claimRole === 'Admin' &&
          ['College', 'Government'].includes(claimAdminType)
        ) {
          setLoggedUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            role: 'Admin',
            adminType: claimAdminType
          });
          setPage('dashboard');
          return;
        }

        const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (!active) return;

        if (userDoc.exists()) {
          const userData = userDoc.data();
          if (userData.role === 'Student' || userData.role === 'Public') {
            setLoggedUser({
              uid: firebaseUser.uid,
              role: userData.role,
              name: userData.name || '',
              email: firebaseUser.email,
              identity: userData.identity || '',
              mobile:
                userData.mobile ||
                (userData.role === 'Public' ? userData.identity || '' : '')
            });
            setPage('dashboard');
          }
        }
      } catch (err) {
        console.error('Session restoration error:', err);
      } finally {
        if (active) setAuthChecking(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Load Firestore profile for Student and Public users
  useEffect(() => {
    if (!loggedUser?.uid || loggedUser.role === 'Admin') return;

    let cancelled = false;

    const loadProfile = async () => {
      try {
        const profileDoc = await getDoc(doc(db, 'users', loggedUser.uid));
        if (!cancelled && profileDoc.exists()) {
          setProfile(profileDoc.data());
        }
      } catch (err) {
        console.error('Profile loading error:', err);
      }
    };

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [loggedUser]);

  // Live Firestore complaints subscription strictly scoped by role & adminType
  useEffect(() => {
    if (!loggedUser?.uid) return;

    let complaintsQuery;

    if (
      loggedUser.role === 'Admin' &&
      loggedUser.adminType === 'College'
    ) {
      complaintsQuery = query(
        collection(db, 'complaints'),
        where('role', '==', 'Student')
      );
    } else if (
      loggedUser.role === 'Admin' &&
      loggedUser.adminType === 'Government'
    ) {
      complaintsQuery = query(
        collection(db, 'complaints'),
        where('complaintType', '==', 'Government')
      );
    } else if (loggedUser.role === 'Student') {
      complaintsQuery = query(
        collection(db, 'complaints'),
        where('userId', '==', loggedUser.uid),
        where('role', '==', 'Student')
      );
    } else if (loggedUser.role === 'Public') {
      complaintsQuery = query(
        collection(db, 'complaints'),
        where('userId', '==', loggedUser.uid),
        where('complaintType', '==', 'Government')
      );
    } else {
      return;
    }

    const unsubscribe = onSnapshot(
      complaintsQuery,
      (snapshot) => {
        const items = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data()
        }));

        items.sort((a, b) => {
          const dateA = a.createdAt?.toMillis?.() || 0;
          const dateB = b.createdAt?.toMillis?.() || 0;
          return dateB - dateA;
        });

        setComplaints(items);
        setError('');
      },
      (err) => {
        console.error('Complaint loading error:', err);
        setError(getFriendlyAuthError(err));
      }
    );

    return () => unsubscribe();
  }, [loggedUser]);

  const studentCounts = useMemo(
    () => getStatusCounts(complaints),
    [complaints]
  );

  // Submit a student (College) complaint
  const handleComplaintSubmit = async (e) => {
    e.preventDefault();

    if (!loggedUser?.uid || loggedUser.role !== 'Student') {
      setError('Please log in with a student account.');
      return;
    }

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (!trimmedTitle || !category || !trimmedDescription) {
      setError('Please fill in all required fields.');
      return;
    }

    try {
      setLoading(true);
      setError('');

      const complaintRef = doc(collection(db, 'complaints'));

      await setDoc(complaintRef, {
        complaintId: complaintRef.id,
        userId: loggedUser.uid,
        studentName: profile?.name || loggedUser.name || '',
        email: loggedUser.email || '',
        collegeId: profile?.identity || loggedUser.identity || '',
        role: 'Student',
        complaintType: 'College',
        title: trimmedTitle,
        category,
        description: trimmedDescription,
        status: 'Submitted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      setNotice({
        type: 'success',
        message: `Complaint submitted successfully! Complaint ID: ${complaintRef.id}`
      });

      setTitle('');
      setCategory('');
      setDescription('');
      setPage('myComplaints');
    } catch (err) {
      console.error('Complaint submission error:', err);
      setError(getFriendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  // Update complaint status (used by both College Admin and Government Admin)
  const handleStatusChange = async (complaintId, newStatus) => {
    try {
      await updateDoc(doc(db, 'complaints', complaintId), {
        status: newStatus,
        updatedAt: serverTimestamp()
      });

      return { success: true };
    } catch (err) {
      console.error('Status update error:', err);
      return { success: false, message: getFriendlyAuthError(err) };
    }
  };

  const handleCollegeStatusChange = async (complaintId, newStatus) => {
    setCollegeAdminFeedback(null);
    const result = await handleStatusChange(complaintId, newStatus);
    if (result.success) {
      setCollegeAdminFeedback({
        type: 'success',
        message: `Complaint status updated to "${newStatus}".`
      });
    } else {
      setCollegeAdminFeedback({
        type: 'error',
        message: result.message || 'Unable to update complaint status.'
      });
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setLoggedUser(null);
      setProfile(null);
      setComplaints([]);
      setError('');
      setNotice(null);
      setCollegeAdminFeedback(null);
      setLoginMessage('');
      setPage('home');
    } catch (err) {
      console.error('Logout error:', err);
      setError('Unable to log out. Please try again.');
    }
  };

  if (authChecking) {
    return (
      <div className="loading-screen">
        <div className="spinner" aria-hidden="true" />
        <p>Checking session...</p>
      </div>
    );
  }

  return (
    <div className="app">
      {/* HOME PAGE: FOUR SEPARATE PORTALS */}
      {page === 'home' && (
        <div className="home-shell">
          <header className="hero-header">
            <div className="hero-inner">
              <span className="hero-badge">Unified Grievance Redressal</span>
              <h1>Complaint Management System</h1>
              <p>College &amp; Government Grievance Portal</p>
            </div>
          </header>

          <main className="home-main">
            <div className="home-intro">
              <h2>Select Your Portal</h2>
              <p>
                Choose your dedicated portal to submit complaints, track live
                status updates, or manage grievances securely.
              </p>
            </div>

            <section className="portal-grid">
              <div className="portal-card portal-card-student">
                <span className="portal-badge portal-badge-student">
                  College Complaints
                </span>
                <h3>Student Portal</h3>
                <p>
                  Submit college-related complaints, receive a Complaint ID, and
                  track live resolution updates.
                </p>
                <button
                  className="btn btn-primary btn-block"
                  onClick={() => openLogin('Student')}
                >
                  Student Login
                </button>
              </div>

              <div className="portal-card portal-card-public">
                <span className="portal-badge portal-badge-public">
                  Government Complaints
                </span>
                <h3>Public Portal</h3>
                <p>
                  Register as a citizen, submit government department
                  complaints, and track live status updates.
                </p>
                <button
                  className="btn btn-public btn-block"
                  onClick={() => openLogin('Public')}
                >
                  Public User Login
                </button>
              </div>

              <div className="portal-card portal-card-college-admin">
                <span className="portal-badge portal-badge-college-admin">
                  Administration
                </span>
                <h3>College Admin</h3>
                <p>
                  Review student submissions, manage college grievances, and
                  update complaint statuses.
                </p>
                <button
                  className="btn btn-college-admin btn-block"
                  onClick={() => openLogin('College Admin')}
                >
                  College Admin Login
                </button>
              </div>

              <div className="portal-card portal-card-gov-admin">
                <span className="portal-badge portal-badge-gov-admin">
                  Administration
                </span>
                <h3>Government Admin</h3>
                <p>
                  Search, filter, and manage citizen government complaints
                  across departments.
                </p>
                <button
                  className="btn btn-gov-admin btn-block"
                  onClick={() => openLogin('Government Admin')}
                >
                  Government Admin Login
                </button>
              </div>
            </section>
          </main>
        </div>
      )}

      {/* LOGIN */}
      {page === 'login' && (
        <Login
          role={role}
          initialMessage={loginMessage}
          onClearMessage={() => setLoginMessage('')}
          onBack={() => {
            setLoginMessage('');
            setPage('home');
          }}
          onLogin={handleLogin}
          onRegister={() => {
            setLoginMessage('');
            setPage('register');
          }}
        />
      )}

      {/* REGISTER */}
      {page === 'register' && (
        <Register
          role={role}
          onBack={() => setPage('login')}
          onRegister={(_details, successMessage) => {
            setLoginMessage(
              successMessage || 'Registration successful! Please log in.'
            );
            setPage('login');
          }}
        />
      )}

      {/* STUDENT DASHBOARD (preserved) */}
      {page === 'dashboard' && loggedUser?.role === 'Student' && (
        <div className="portal-shell">
          <header className="portal-header portal-header-student">
            <div className="portal-header-inner">
              <div>
                <span className="header-eyebrow">College Portal</span>
                <h1>Student Dashboard</h1>
                <p>College Complaint Management System</p>
              </div>
              <div className="header-actions">
                <span className="live-indicator">
                  <span className="live-dot" /> Live Sync
                </span>
                <button className="btn btn-light-outline" onClick={handleLogout}>
                  Logout
                </button>
              </div>
            </div>
          </header>

          <main className="portal-main">
            <section className="profile-banner">
              <div>
                <h2>
                  Welcome, {profile?.name || loggedUser.name || 'Student'}!
                </h2>
                <div className="profile-meta">
                  <span>
                    <strong>Email:</strong>{' '}
                    {profile?.email || loggedUser.email}
                  </span>
                  <span>
                    <strong>College ID:</strong>{' '}
                    {profile?.identity || loggedUser.identity || 'Not available'}
                  </span>
                  <span>
                    <strong>Role:</strong> Student
                  </span>
                </div>
              </div>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setError('');
                  setNotice(null);
                  setPage('newComplaint');
                }}
              >
                + Submit New Complaint
              </button>
            </section>

            <section className="stats-grid">
              <div className="stat-card">
                <span className="stat-label">Total Complaints</span>
                <strong className="stat-value">{studentCounts.total}</strong>
              </div>
              <div className="stat-card stat-submitted">
                <span className="stat-label">Submitted</span>
                <strong className="stat-value">{studentCounts.submitted}</strong>
              </div>
              <div className="stat-card stat-review">
                <span className="stat-label">Under Review</span>
                <strong className="stat-value">
                  {studentCounts.underReview}
                </strong>
              </div>
              <div className="stat-card stat-progress">
                <span className="stat-label">In Progress</span>
                <strong className="stat-value">
                  {studentCounts.inProgress}
                </strong>
              </div>
              <div className="stat-card stat-resolved">
                <span className="stat-label">Resolved</span>
                <strong className="stat-value">{studentCounts.resolved}</strong>
              </div>
            </section>

            <section className="cards-grid">
              <div className="action-card">
                <h3>Submit New Complaint</h3>
                <p>Report a college-related problem to the administration.</p>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setError('');
                    setNotice(null);
                    setPage('newComplaint');
                  }}
                >
                  Submit Complaint
                </button>
              </div>

              <div className="action-card">
                <h3>My Complaints</h3>
                <p>View all your submitted college complaints.</p>
                <button
                  className="btn btn-secondary"
                  onClick={() => setPage('myComplaints')}
                >
                  View Complaints ({complaints.length})
                </button>
              </div>

              <div className="action-card">
                <h3>Track Complaint</h3>
                <p>Check live status updates for your complaints.</p>
                <button
                  className="btn btn-secondary"
                  onClick={() => setPage('myComplaints')}
                >
                  Track Status
                </button>
              </div>
            </section>
          </main>
        </div>
      )}

      {/* STUDENT NEW COMPLAINT FORM (preserved) */}
      {page === 'newComplaint' && loggedUser?.role === 'Student' && (
        <div className="portal-shell">
          <header className="portal-header portal-header-student">
            <div className="portal-header-inner">
              <div>
                <span className="header-eyebrow">College Portal</span>
                <h1>Submit New Complaint</h1>
                <p>Provide the details of your college complaint</p>
              </div>
              <button
                className="btn btn-light-outline"
                onClick={() => setPage('dashboard')}
              >
                ← Dashboard
              </button>
            </div>
          </header>

          <main className="portal-main">
            <section className="panel form-panel">
              {error && (
                <div className="alert alert-error" role="alert">
                  {error}
                </div>
              )}

              <form onSubmit={handleComplaintSubmit} className="form-grid">
                <div className="form-field">
                  <label htmlFor="student-title">Complaint Title</label>
                  <input
                    id="student-title"
                    type="text"
                    placeholder="Enter complaint title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="student-category">Complaint Category</label>
                  <select
                    id="student-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    required
                  >
                    <option value="">Select category</option>
                    {COLLEGE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="student-description">
                    Complaint Description
                  </label>
                  <textarea
                    id="student-description"
                    placeholder="Explain your complaint in detail"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows="5"
                    required
                  />
                </div>

                <div className="form-actions">
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={loading}
                  >
                    {loading ? 'Submitting...' : 'Submit Complaint'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setPage('dashboard')}
                  >
                    Back to Dashboard
                  </button>
                </div>
              </form>
            </section>
          </main>
        </div>
      )}

      {/* STUDENT MY COMPLAINTS (preserved + live timeline) */}
      {page === 'myComplaints' && loggedUser?.role === 'Student' && (
        <div className="portal-shell">
          <header className="portal-header portal-header-student">
            <div className="portal-header-inner">
              <div>
                <span className="header-eyebrow">College Portal</span>
                <h1>My Complaints</h1>
                <p>Live tracking of all your submitted college complaints</p>
              </div>
              <div className="header-actions">
                <button
                  className="btn btn-light-outline"
                  onClick={() => setPage('dashboard')}
                >
                  ← Dashboard
                </button>
                <button
                  className="btn btn-light-outline"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </div>
            </div>
          </header>

          <main className="portal-main">
            {notice && (
              <div
                className={`alert ${
                  notice.type === 'success' ? 'alert-success' : 'alert-error'
                }`}
                role="status"
              >
                <span>{notice.message}</span>
                <button
                  type="button"
                  className="alert-dismiss"
                  onClick={() => setNotice(null)}
                >
                  ×
                </button>
              </div>
            )}

            {error && (
              <div className="alert alert-error" role="alert">
                {error}
              </div>
            )}

            {complaints.length === 0 ? (
              <section className="panel empty-state">
                <p>You have not submitted any complaints yet.</p>
                <button
                  className="btn btn-primary"
                  onClick={() => setPage('newComplaint')}
                >
                  Submit Your First Complaint
                </button>
              </section>
            ) : (
              <div className="complaint-list">
                {complaints.map((complaint) => (
                  <section className="panel complaint-card" key={complaint.id}>
                    <div className="track-result-header">
                      <div>
                        <span className="mono-pill">
                          {complaint.complaintId || complaint.id}
                        </span>
                        <h3>{complaint.title}</h3>
                      </div>
                      <StatusBadge status={complaint.status} />
                    </div>

                    <StatusTimeline status={complaint.status} />

                    <div className="detail-grid">
                      <div>
                        <span className="detail-label">Category</span>
                        <p>{complaint.category}</p>
                      </div>
                      <div>
                        <span className="detail-label">Submitted On</span>
                        <p>{formatDateTime(complaint.createdAt)}</p>
                      </div>
                    </div>

                    <div className="detail-description">
                      <span className="detail-label">Description</span>
                      <p>{complaint.description}</p>
                    </div>
                  </section>
                ))}
              </div>
            )}
          </main>
        </div>
      )}

      {/* PUBLIC PORTAL */}
      {page === 'dashboard' && loggedUser?.role === 'Public' && (
        <PublicPortal
          loggedUser={loggedUser}
          profile={profile}
          complaints={complaints}
          error={error}
          onLogout={handleLogout}
        />
      )}

      {/* COLLEGE ADMIN DASHBOARD (preserved) */}
      {page === 'dashboard' &&
        loggedUser?.role === 'Admin' &&
        loggedUser?.adminType === 'College' && (
          <div className="portal-shell">
            <header className="portal-header portal-header-college-admin">
              <div className="portal-header-inner">
                <div>
                  <span className="header-eyebrow">College Administration</span>
                  <h1>College Admin Dashboard</h1>
                  <p>College Complaint Management System</p>
                </div>
                <div className="header-actions">
                  <span className="live-indicator">
                    <span className="live-dot" /> Live Sync
                  </span>
                  <button
                    className="btn btn-light-outline"
                    onClick={handleLogout}
                  >
                    Logout
                  </button>
                </div>
              </div>
            </header>

            <main className="portal-main">
              <section className="profile-banner">
                <div>
                  <h2>Welcome, College Admin!</h2>
                  <div className="profile-meta">
                    <span>
                      <strong>Email:</strong> {loggedUser.email}
                    </span>
                    <span>
                      <strong>Admin Type:</strong> College
                    </span>
                  </div>
                </div>
                <span className="scope-pill">
                  Scope: College Complaints Only
                </span>
              </section>

              <section className="stats-grid">
                <div className="stat-card">
                  <span className="stat-label">Total Student Complaints</span>
                  <strong className="stat-value">{studentCounts.total}</strong>
                </div>
                <div className="stat-card stat-submitted">
                  <span className="stat-label">Submitted</span>
                  <strong className="stat-value">
                    {studentCounts.submitted}
                  </strong>
                </div>
                <div className="stat-card stat-review">
                  <span className="stat-label">Under Review</span>
                  <strong className="stat-value">
                    {studentCounts.underReview}
                  </strong>
                </div>
                <div className="stat-card stat-progress">
                  <span className="stat-label">In Progress</span>
                  <strong className="stat-value">
                    {studentCounts.inProgress}
                  </strong>
                </div>
                <div className="stat-card stat-resolved">
                  <span className="stat-label">Resolved</span>
                  <strong className="stat-value">
                    {studentCounts.resolved}
                  </strong>
                </div>
              </section>

              {collegeAdminFeedback && (
                <div
                  className={`alert ${
                    collegeAdminFeedback.type === 'success'
                      ? 'alert-success'
                      : 'alert-error'
                  }`}
                  role="status"
                >
                  <span>{collegeAdminFeedback.message}</span>
                  <button
                    type="button"
                    className="alert-dismiss"
                    onClick={() => setCollegeAdminFeedback(null)}
                  >
                    ×
                  </button>
                </div>
              )}

              {error && (
                <div className="alert alert-error" role="alert">
                  {error}
                </div>
              )}

              <section className="panel">
                <div className="panel-header">
                  <h2>Student Complaints</h2>
                </div>

                {complaints.length === 0 ? (
                  <div className="empty-state">
                    <p>No student complaints found.</p>
                  </div>
                ) : (
                  <div className="complaint-list">
                    {complaints.map((complaint) => (
                      <article
                        className="complaint-card-inner"
                        key={complaint.id}
                      >
                        <div className="track-result-header">
                          <div>
                            <span className="mono-pill">
                              {complaint.complaintId || complaint.id}
                            </span>
                            <h3>{complaint.title}</h3>
                          </div>
                          <StatusBadge status={complaint.status} />
                        </div>

                        <div className="detail-grid">
                          <div>
                            <span className="detail-label">Student Name</span>
                            <p>{complaint.studentName}</p>
                          </div>
                          <div>
                            <span className="detail-label">Student Email</span>
                            <p>{complaint.email}</p>
                          </div>
                          <div>
                            <span className="detail-label">College ID</span>
                            <p>{complaint.collegeId || 'Not available'}</p>
                          </div>
                          <div>
                            <span className="detail-label">Category</span>
                            <p>{complaint.category}</p>
                          </div>
                          <div>
                            <span className="detail-label">Submitted On</span>
                            <p>{formatDateTime(complaint.createdAt)}</p>
                          </div>
                        </div>

                        <div className="detail-description">
                          <span className="detail-label">Description</span>
                          <p>{complaint.description}</p>
                        </div>

                        <div className="modal-update-box">
                          <label htmlFor={`status-${complaint.id}`}>
                            Update Complaint Status
                          </label>
                          <select
                            id={`status-${complaint.id}`}
                            className="filter-select"
                            value={complaint.status}
                            onChange={(e) =>
                              handleCollegeStatusChange(
                                complaint.id,
                                e.target.value
                              )
                            }
                          >
                            {COMPLAINT_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </main>
          </div>
        )}

      {/* GOVERNMENT ADMIN DASHBOARD */}
      {page === 'dashboard' &&
        loggedUser?.role === 'Admin' &&
        loggedUser?.adminType === 'Government' && (
          <GovernmentAdminDashboard
            loggedUser={loggedUser}
            complaints={complaints}
            error={error}
            onStatusChange={handleStatusChange}
            onLogout={handleLogout}
          />
        )}
    </div>
  );
}

export default App;
