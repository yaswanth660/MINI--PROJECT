import { useMemo, useState } from 'react';
import {
  collection,
  doc,
  setDoc,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  COMPLAINT_STATUSES,
  GOVERNMENT_CATEGORIES,
  GOVERNMENT_DEPARTMENTS,
  formatDateOnly,
  formatDateTime,
  getFriendlyAuthError,
  getStatusCounts
} from '../constants';
import StatusBadge from './StatusBadge';
import StatusTimeline from './StatusTimeline';

function PublicPortal({ loggedUser, profile, complaints, error, onLogout }) {
  const [activeTab, setActiveTab] = useState('overview');

  // Government Complaint Form state (null means fall back to loaded profile/user value)
  const [fullNameInput, setFullNameInput] = useState(null);
  const [emailInput, setEmailInput] = useState(null);
  const [mobileInput, setMobileInput] = useState(null);
  const fullName = fullNameInput ?? profile?.name ?? loggedUser?.name ?? '';
  const email = emailInput ?? profile?.email ?? loggedUser?.email ?? '';
  const mobileNumber =
    mobileInput ??
    profile?.mobile ??
    profile?.identity ??
    loggedUser?.mobile ??
    loggedUser?.identity ??
    '';
  const [department, setDepartment] = useState('');
  const [category, setCategory] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState(null);

  // My Complaints filtering & details modal
  const [searchId, setSearchId] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedComplaintId, setSelectedComplaintId] = useState(null);

  // Track Complaint tab state
  const [trackQuery, setTrackQuery] = useState('');
  const [trackError, setTrackError] = useState('');
  const [trackedId, setTrackedId] = useState(null);

  const counts = useMemo(() => getStatusCounts(complaints), [complaints]);

  const selectedComplaint = useMemo(
    () => complaints.find((item) => item.id === selectedComplaintId) || null,
    [complaints, selectedComplaintId]
  );

  const trackedComplaint = useMemo(
    () => complaints.find((item) => item.id === trackedId) || null,
    [complaints, trackedId]
  );

  const filteredComplaints = useMemo(() => {
    const q = searchId.trim().toLowerCase();
    return complaints.filter((item) => {
      const matchesStatus =
        statusFilter === 'All' || item.status === statusFilter;
      const matchesQuery =
        !q ||
        (item.complaintId || '').toLowerCase().includes(q) ||
        (item.id || '').toLowerCase().includes(q) ||
        (item.title || '').toLowerCase().includes(q) ||
        (item.department || '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [complaints, searchId, statusFilter]);

  const handleComplaintSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitSuccess(null);

    if (!loggedUser?.uid || loggedUser.role !== 'Public') {
      setFormError('Please log in with a Public user account.');
      return;
    }

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedMobile = mobileNumber.trim();
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (trimmedName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(trimmedEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }
    const mobileDigits = trimmedMobile.replace(/\D/gu, '');
    if (mobileDigits.length < 10 || mobileDigits.length > 15) {
      setFormError('Please enter a valid mobile number (10 to 15 digits).');
      return;
    }
    if (!department) {
      setFormError('Please select a government department.');
      return;
    }
    if (!category) {
      setFormError('Please select a complaint category.');
      return;
    }
    if (trimmedTitle.length < 3) {
      setFormError('Please enter a descriptive complaint title (at least 3 characters).');
      return;
    }
    if (trimmedDescription.length < 10) {
      setFormError('Please describe your complaint in detail (at least 10 characters).');
      return;
    }

    try {
      setSubmitting(true);

      const complaintRef = doc(collection(db, 'complaints'));
      const readableId = `GOV-${complaintRef.id.slice(0, 8).toUpperCase()}`;

      await setDoc(complaintRef, {
        complaintId: readableId,
        userId: loggedUser.uid,
        role: 'Public',
        complaintType: 'Government',
        fullName: trimmedName,
        citizenName: trimmedName,
        email: trimmedEmail,
        mobileNumber: trimmedMobile,
        department,
        category,
        title: trimmedTitle,
        description: trimmedDescription,
        status: 'Submitted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      setSubmitSuccess({
        complaintId: readableId,
        docId: complaintRef.id,
        title: trimmedTitle
      });

      setDepartment('');
      setCategory('');
      setTitle('');
      setDescription('');
    } catch (err) {
      console.error('Government complaint submission error:', err);
      setFormError(getFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackSearch = (e) => {
    e.preventDefault();
    setTrackError('');
    const target = trackQuery.trim().toLowerCase();

    if (!target) {
      setTrackError('Please enter a Complaint ID to track.');
      setTrackedId(null);
      return;
    }

    const match = complaints.find(
      (item) =>
        (item.complaintId || '').toLowerCase() === target ||
        (item.id || '').toLowerCase() === target
    );

    if (!match) {
      setTrackedId(null);
      setTrackError(
        'No complaint found with that ID in your account. Check the ID and try again.'
      );
      return;
    }

    setTrackedId(match.id);
  };

  const copyId = async (idText) => {
    try {
      await navigator.clipboard.writeText(idText);
    } catch {
      // Clipboard may be unavailable in some contexts
    }
  };

  const displayName = profile?.name || loggedUser?.name || 'Citizen';
  const displayMobile =
    profile?.mobile || profile?.identity || loggedUser?.mobile || loggedUser?.identity || 'Not available';

  return (
    <div className="portal-shell">
      <header className="portal-header portal-header-public">
        <div className="portal-header-inner">
          <div>
            <span className="header-eyebrow">Public Grievance Portal</span>
            <h1>Public Dashboard</h1>
            <p>Submit and track government-related complaints with live updates</p>
          </div>
          <div className="header-actions">
            <span className="live-indicator" title="Live Firestore updates enabled">
              <span className="live-dot" /> Live Sync
            </span>
            <button className="btn btn-light-outline" onClick={onLogout}>
              Logout
            </button>
          </div>
        </div>
      </header>

      <nav className="portal-nav" aria-label="Public portal navigation">
        <div className="portal-nav-inner">
          <button
            className={`nav-tab ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            Dashboard Overview
          </button>
          <button
            className={`nav-tab ${activeTab === 'submit' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('submit');
              setFormError('');
            }}
          >
            Submit Complaint
          </button>
          <button
            className={`nav-tab ${activeTab === 'myComplaints' ? 'active' : ''}`}
            onClick={() => setActiveTab('myComplaints')}
          >
            My Complaints ({complaints.length})
          </button>
          <button
            className={`nav-tab ${activeTab === 'track' ? 'active' : ''}`}
            onClick={() => setActiveTab('track')}
          >
            Track Complaint
          </button>
        </div>
      </nav>

      <main className="portal-main">
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <>
            <section className="profile-banner">
              <div>
                <h2>Welcome, {displayName}!</h2>
                <div className="profile-meta">
                  <span><strong>Email:</strong> {profile?.email || loggedUser?.email}</span>
                  <span><strong>Mobile:</strong> {displayMobile}</span>
                  <span><strong>Portal:</strong> Public (Government Complaints)</span>
                </div>
              </div>
              <button
                className="btn btn-primary"
                onClick={() => setActiveTab('submit')}
              >
                + New Government Complaint
              </button>
            </section>

            <section className="stats-grid">
              <div className="stat-card">
                <span className="stat-label">Total Complaints</span>
                <strong className="stat-value">{counts.total}</strong>
              </div>
              <div className="stat-card stat-submitted">
                <span className="stat-label">Submitted</span>
                <strong className="stat-value">{counts.submitted}</strong>
              </div>
              <div className="stat-card stat-review">
                <span className="stat-label">Under Review</span>
                <strong className="stat-value">{counts.underReview}</strong>
              </div>
              <div className="stat-card stat-progress">
                <span className="stat-label">In Progress</span>
                <strong className="stat-value">{counts.inProgress}</strong>
              </div>
              <div className="stat-card stat-resolved">
                <span className="stat-label">Resolved</span>
                <strong className="stat-value">{counts.resolved}</strong>
              </div>
            </section>

            <section className="cards-grid">
              <div className="action-card">
                <h3>Submit Government Complaint</h3>
                <p>Report civic, utility, infrastructure, or public service issues directly to the relevant department.</p>
                <button
                  className="btn btn-primary"
                  onClick={() => setActiveTab('submit')}
                >
                  Submit Complaint
                </button>
              </div>
              <div className="action-card">
                <h3>My Complaints</h3>
                <p>Review all complaints you have submitted and inspect full details and timestamps.</p>
                <button
                  className="btn btn-secondary"
                  onClick={() => setActiveTab('myComplaints')}
                >
                  View All ({complaints.length})
                </button>
              </div>
              <div className="action-card">
                <h3>Track Live Status</h3>
                <p>Enter your unique Complaint ID to monitor live review, progress, and resolution updates.</p>
                <button
                  className="btn btn-secondary"
                  onClick={() => setActiveTab('track')}
                >
                  Track Complaint
                </button>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h3>Recent Complaints</h3>
                {complaints.length > 0 && (
                  <button
                    className="link-button"
                    onClick={() => setActiveTab('myComplaints')}
                  >
                    View all →
                  </button>
                )}
              </div>

              {complaints.length === 0 ? (
                <div className="empty-state">
                  <p>You have not submitted any government complaints yet.</p>
                  <button
                    className="btn btn-primary"
                    onClick={() => setActiveTab('submit')}
                  >
                    Submit Your First Complaint
                  </button>
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Complaint ID</th>
                        <th>Title</th>
                        <th>Department</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {complaints.slice(0, 5).map((item) => (
                        <tr key={item.id}>
                          <td className="mono-cell">{item.complaintId || item.id}</td>
                          <td>{item.title}</td>
                          <td>{item.department || 'General'}</td>
                          <td>{formatDateOnly(item.createdAt)}</td>
                          <td><StatusBadge status={item.status} /></td>
                          <td>
                            <button
                              className="btn btn-sm btn-secondary"
                              onClick={() => setSelectedComplaintId(item.id)}
                            >
                              Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {/* SUBMIT GOVERNMENT COMPLAINT TAB */}
        {activeTab === 'submit' && (
          <section className="panel form-panel">
            <div className="panel-header">
              <div>
                <h2>Submit Government Complaint</h2>
                <p className="panel-subtitle">
                  Provide complete details so the relevant department can review your complaint quickly.
                </p>
              </div>
            </div>

            {submitSuccess && (
              <div className="alert alert-success success-box" role="status">
                <div>
                  <strong>Complaint submitted successfully!</strong>
                  <p>
                    Your unique Complaint ID is{' '}
                    <code className="id-pill">{submitSuccess.complaintId}</code>
                  </p>
                  <div className="success-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() => copyId(submitSuccess.complaintId)}
                    >
                      Copy ID
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        setTrackedId(submitSuccess.docId);
                        setTrackQuery(submitSuccess.complaintId);
                        setTrackError('');
                        setActiveTab('track');
                      }}
                    >
                      Track Live Status
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setActiveTab('myComplaints')}
                    >
                      View My Complaints
                    </button>
                  </div>
                </div>
              </div>
            )}

            {formError && (
              <div className="alert alert-error" role="alert">
                {formError}
              </div>
            )}

            <form onSubmit={handleComplaintSubmit} className="form-grid" noValidate>
              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="gov-fullname">Full Name *</label>
                  <input
                    id="gov-fullname"
                    type="text"
                    placeholder="Enter your full name"
                    value={fullName}
                    onChange={(e) => setFullNameInput(e.target.value)}
                    required
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="gov-email">Email Address *</label>
                  <input
                    id="gov-email"
                    type="email"
                    placeholder="Enter your email address"
                    value={email}
                    onChange={(e) => setEmailInput(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="gov-mobile">Mobile Number *</label>
                  <input
                    id="gov-mobile"
                    type="tel"
                    placeholder="Enter 10-digit mobile number"
                    value={mobileNumber}
                    onChange={(e) => setMobileInput(e.target.value)}
                    required
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="gov-department">Government Department *</label>
                  <select
                    id="gov-department"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    required
                  >
                    <option value="">Select department</option>
                    {GOVERNMENT_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="gov-category">Complaint Category *</label>
                  <select
                    id="gov-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    required
                  >
                    <option value="">Select category</option>
                    {GOVERNMENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="gov-title">Complaint Title *</label>
                  <input
                    id="gov-title"
                    type="text"
                    placeholder="Brief summary of the issue"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="gov-description">Complaint Description *</label>
                <textarea
                  id="gov-description"
                  placeholder="Describe the issue in detail, including location, dates, and any reference details..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={5}
                  required
                />
              </div>

              <div className="form-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Submitting Complaint...' : 'Submit Government Complaint'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setActiveTab('overview')}
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        {/* MY COMPLAINTS TAB */}
        {activeTab === 'myComplaints' && (
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>My Government Complaints</h2>
                <p className="panel-subtitle">
                  Live updates appear automatically as administrators review your complaints.
                </p>
              </div>
              <button
                className="btn btn-primary"
                onClick={() => setActiveTab('submit')}
              >
                + Submit New
              </button>
            </div>

            <div className="toolbar">
              <input
                type="search"
                className="search-input"
                placeholder="Search by Complaint ID, title, or department..."
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
              />
              <select
                className="filter-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
              >
                <option value="All">All Statuses</option>
                {COMPLAINT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            {filteredComplaints.length === 0 ? (
              <div className="empty-state">
                <p>
                  {complaints.length === 0
                    ? 'You have not submitted any government complaints yet.'
                    : 'No complaints match your current search or filter.'}
                </p>
                {complaints.length > 0 && (
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      setSearchId('');
                      setStatusFilter('All');
                    }}
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Complaint ID</th>
                      <th>Title</th>
                      <th>Department</th>
                      <th>Category</th>
                      <th>Submitted</th>
                      <th>Last Updated</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredComplaints.map((item) => (
                      <tr key={item.id}>
                        <td className="mono-cell">{item.complaintId || item.id}</td>
                        <td className="title-cell">{item.title}</td>
                        <td>{item.department || 'General'}</td>
                        <td>{item.category}</td>
                        <td>{formatDateOnly(item.createdAt)}</td>
                        <td>{formatDateOnly(item.updatedAt)}</td>
                        <td><StatusBadge status={item.status} /></td>
                        <td>
                          <div className="row-actions">
                            <button
                              className="btn btn-sm btn-secondary"
                              onClick={() => setSelectedComplaintId(item.id)}
                            >
                              View
                            </button>
                            <button
                              className="btn btn-sm btn-primary"
                              onClick={() => {
                                setTrackedId(item.id);
                                setTrackQuery(item.complaintId || item.id);
                                setTrackError('');
                                setActiveTab('track');
                              }}
                            >
                              Track
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TRACK COMPLAINT TAB */}
        {activeTab === 'track' && (
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Track Complaint Status</h2>
                <p className="panel-subtitle">
                  Enter your Complaint ID to view real-time progress updates.
                </p>
              </div>
            </div>

            <form onSubmit={handleTrackSearch} className="track-form">
              <input
                type="text"
                className="search-input"
                placeholder="Enter Complaint ID (e.g., GOV-XXXXXXXX)"
                value={trackQuery}
                onChange={(e) => setTrackQuery(e.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                Track Status
              </button>
            </form>

            {complaints.length > 0 && (
              <div className="quick-chips">
                <span className="chips-label">Your recent IDs:</span>
                {complaints.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`chip ${trackedId === item.id ? 'active' : ''}`}
                    onClick={() => {
                      setTrackQuery(item.complaintId || item.id);
                      setTrackedId(item.id);
                      setTrackError('');
                    }}
                  >
                    {item.complaintId || item.id}
                  </button>
                ))}
              </div>
            )}

            {trackError && (
              <div className="alert alert-error" role="alert">
                {trackError}
              </div>
            )}

            {trackedComplaint && (
              <div className="track-result-card">
                <div className="track-result-header">
                  <div>
                    <span className="mono-pill">
                      {trackedComplaint.complaintId || trackedComplaint.id}
                    </span>
                    <h3>{trackedComplaint.title}</h3>
                  </div>
                  <StatusBadge status={trackedComplaint.status} />
                </div>

                <StatusTimeline status={trackedComplaint.status} />

                <div className="detail-grid">
                  <div>
                    <span className="detail-label">Department</span>
                    <p>{trackedComplaint.department || 'General'}</p>
                  </div>
                  <div>
                    <span className="detail-label">Category</span>
                    <p>{trackedComplaint.category}</p>
                  </div>
                  <div>
                    <span className="detail-label">Submitted On</span>
                    <p>{formatDateTime(trackedComplaint.createdAt)}</p>
                  </div>
                  <div>
                    <span className="detail-label">Last Updated</span>
                    <p>{formatDateTime(trackedComplaint.updatedAt)}</p>
                  </div>
                </div>

                <div className="detail-description">
                  <span className="detail-label">Description</span>
                  <p>{trackedComplaint.description}</p>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* DETAIL MODAL */}
      {selectedComplaint && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="public-modal-title"
          onClick={() => setSelectedComplaintId(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="mono-pill">
                  {selectedComplaint.complaintId || selectedComplaint.id}
                </span>
                <h2 id="public-modal-title">{selectedComplaint.title}</h2>
              </div>
              <button
                className="modal-close"
                aria-label="Close details"
                onClick={() => setSelectedComplaintId(null)}
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              <div className="modal-status-row">
                <span>Current Status:</span>
                <StatusBadge status={selectedComplaint.status} />
              </div>

              <StatusTimeline status={selectedComplaint.status} />

              <div className="detail-grid">
                <div>
                  <span className="detail-label">Citizen Name</span>
                  <p>{selectedComplaint.fullName || selectedComplaint.citizenName}</p>
                </div>
                <div>
                  <span className="detail-label">Email</span>
                  <p>{selectedComplaint.email}</p>
                </div>
                <div>
                  <span className="detail-label">Mobile Number</span>
                  <p>{selectedComplaint.mobileNumber || 'Not provided'}</p>
                </div>
                <div>
                  <span className="detail-label">Department</span>
                  <p>{selectedComplaint.department || 'General'}</p>
                </div>
                <div>
                  <span className="detail-label">Category</span>
                  <p>{selectedComplaint.category}</p>
                </div>
                <div>
                  <span className="detail-label">Complaint Type</span>
                  <p>{selectedComplaint.complaintType || 'Government'}</p>
                </div>
                <div>
                  <span className="detail-label">Submitted Date</span>
                  <p>{formatDateTime(selectedComplaint.createdAt)}</p>
                </div>
                <div>
                  <span className="detail-label">Last Updated</span>
                  <p>{formatDateTime(selectedComplaint.updatedAt)}</p>
                </div>
              </div>

              <div className="detail-description">
                <span className="detail-label">Complaint Description</span>
                <p>{selectedComplaint.description}</p>
              </div>
            </div>

            <div className="modal-footer">
              <button
                className="btn btn-secondary"
                onClick={() => setSelectedComplaintId(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PublicPortal;
