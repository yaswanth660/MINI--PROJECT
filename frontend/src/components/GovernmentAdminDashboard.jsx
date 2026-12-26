import { useMemo, useState } from 'react';
import {
  COMPLAINT_STATUSES,
  GOVERNMENT_CATEGORIES,
  GOVERNMENT_DEPARTMENTS,
  formatDateOnly,
  formatDateTime,
  getStatusCounts
} from '../constants';
import StatusBadge from './StatusBadge';
import StatusTimeline from './StatusTimeline';

function GovernmentAdminDashboard({
  loggedUser,
  complaints,
  error,
  onStatusChange,
  onLogout
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedComplaintId, setSelectedComplaintId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Strictly safeguard that only Government complaints are shown
  const govComplaints = useMemo(
    () => complaints.filter((item) => item.complaintType === 'Government'),
    [complaints]
  );

  const counts = useMemo(() => getStatusCounts(govComplaints), [govComplaints]);

  const departmentOptions = useMemo(() => {
    const set = new Set(GOVERNMENT_DEPARTMENTS);
    govComplaints.forEach((c) => {
      if (c.department) set.add(c.department);
    });
    return Array.from(set);
  }, [govComplaints]);

  const categoryOptions = useMemo(() => {
    const set = new Set(GOVERNMENT_CATEGORIES);
    govComplaints.forEach((c) => {
      if (c.category) set.add(c.category);
    });
    return Array.from(set);
  }, [govComplaints]);

  const filteredComplaints = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    return govComplaints.filter((item) => {
      const matchesSearch =
        !q ||
        (item.complaintId || '').toLowerCase().includes(q) ||
        (item.id || '').toLowerCase().includes(q) ||
        (item.title || '').toLowerCase().includes(q) ||
        (item.fullName || item.citizenName || '').toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q);

      const matchesDepartment =
        departmentFilter === 'All' || item.department === departmentFilter;
      const matchesCategory =
        categoryFilter === 'All' || item.category === categoryFilter;
      const matchesStatus =
        statusFilter === 'All' || item.status === statusFilter;

      return (
        matchesSearch && matchesDepartment && matchesCategory && matchesStatus
      );
    });
  }, [govComplaints, searchTerm, departmentFilter, categoryFilter, statusFilter]);

  const selectedComplaint = useMemo(
    () => govComplaints.find((item) => item.id === selectedComplaintId) || null,
    [govComplaints, selectedComplaintId]
  );

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    departmentFilter !== 'All' ||
    categoryFilter !== 'All' ||
    statusFilter !== 'All';

  const clearFilters = () => {
    setSearchTerm('');
    setDepartmentFilter('All');
    setCategoryFilter('All');
    setStatusFilter('All');
  };

  const handleUpdateStatus = async (docId, newStatus) => {
    setFeedback(null);
    setUpdatingId(docId);

    const result = await onStatusChange(docId, newStatus);

    if (result?.success) {
      setFeedback({
        type: 'success',
        message: `Complaint status updated to "${newStatus}".`
      });
    } else {
      setFeedback({
        type: 'error',
        message: result?.message || 'Unable to update complaint status.'
      });
    }

    setUpdatingId(null);
  };

  return (
    <div className="portal-shell">
      <header className="portal-header portal-header-gov-admin">
        <div className="portal-header-inner">
          <div>
            <span className="header-eyebrow">Government Administration</span>
            <h1>Government Admin Dashboard</h1>
            <p>Review, filter, and resolve citizen government complaints</p>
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

      <main className="portal-main">
        <section className="profile-banner">
          <div>
            <h2>Welcome, Government Admin</h2>
            <div className="profile-meta">
              <span><strong>Email:</strong> {loggedUser.email}</span>
              <span><strong>Role:</strong> {loggedUser.role}</span>
              <span><strong>Admin Type:</strong> {loggedUser.adminType}</span>
            </div>
          </div>
          <span className="scope-pill">Scope: Government Complaints Only</span>
        </section>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        {feedback && (
          <div
            className={`alert ${
              feedback.type === 'success' ? 'alert-success' : 'alert-error'
            }`}
            role="status"
          >
            <span>{feedback.message}</span>
            <button
              type="button"
              className="alert-dismiss"
              aria-label="Dismiss message"
              onClick={() => setFeedback(null)}
            >
              ×
            </button>
          </div>
        )}

        {/* SUMMARY KPI CARDS */}
        <section className="stats-grid" aria-label="Government complaint summary">
          <button
            type="button"
            className={`stat-card stat-clickable ${statusFilter === 'All' ? 'stat-selected' : ''}`}
            onClick={() => setStatusFilter('All')}
          >
            <span className="stat-label">Total Government Complaints</span>
            <strong className="stat-value">{counts.total}</strong>
          </button>

          <button
            type="button"
            className={`stat-card stat-submitted stat-clickable ${statusFilter === 'Submitted' ? 'stat-selected' : ''}`}
            onClick={() => setStatusFilter('Submitted')}
          >
            <span className="stat-label">Submitted</span>
            <strong className="stat-value">{counts.submitted}</strong>
          </button>

          <button
            type="button"
            className={`stat-card stat-review stat-clickable ${statusFilter === 'Under Review' ? 'stat-selected' : ''}`}
            onClick={() => setStatusFilter('Under Review')}
          >
            <span className="stat-label">Under Review</span>
            <strong className="stat-value">{counts.underReview}</strong>
          </button>

          <button
            type="button"
            className={`stat-card stat-progress stat-clickable ${statusFilter === 'In Progress' ? 'stat-selected' : ''}`}
            onClick={() => setStatusFilter('In Progress')}
          >
            <span className="stat-label">In Progress</span>
            <strong className="stat-value">{counts.inProgress}</strong>
          </button>

          <button
            type="button"
            className={`stat-card stat-resolved stat-clickable ${statusFilter === 'Resolved' ? 'stat-selected' : ''}`}
            onClick={() => setStatusFilter('Resolved')}
          >
            <span className="stat-label">Resolved</span>
            <strong className="stat-value">{counts.resolved}</strong>
          </button>
        </section>

        {/* COMPLAINTS MANAGEMENT PANEL */}
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Government Complaints</h2>
              <p className="panel-subtitle">
                Showing {filteredComplaints.length} of {govComplaints.length}{' '}
                government complaint{govComplaints.length === 1 ? '' : 's'}
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={clearFilters}
              >
                Clear Filters
              </button>
            )}
          </div>

          <div className="toolbar toolbar-admin">
            <input
              type="search"
              className="search-input"
              placeholder="Search by Complaint ID, title, or citizen..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />

            <select
              className="filter-select"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              aria-label="Filter by department"
            >
              <option value="All">All Departments</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <select
              className="filter-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
            >
              <option value="All">All Categories</option>
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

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
                {govComplaints.length === 0
                  ? 'No government complaints have been submitted yet.'
                  : 'No government complaints match your current search or filter criteria.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={clearFilters}
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Complaint ID</th>
                    <th>Title & Department</th>
                    <th>Category</th>
                    <th>Citizen Info</th>
                    <th>Submitted</th>
                    <th>Status</th>
                    <th>Update Status</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredComplaints.map((complaint) => {
                    const citizenName =
                      complaint.fullName || complaint.citizenName || 'Citizen';
                    return (
                      <tr key={complaint.id}>
                        <td className="mono-cell">
                          {complaint.complaintId || complaint.id}
                        </td>
                        <td>
                          <div className="cell-primary">{complaint.title}</div>
                          <div className="cell-secondary">
                            {complaint.department || 'General'}
                          </div>
                        </td>
                        <td>{complaint.category}</td>
                        <td>
                          <div className="cell-primary">{citizenName}</div>
                          <div className="cell-secondary">{complaint.email}</div>
                          {complaint.mobileNumber && (
                            <div className="cell-secondary">
                              {complaint.mobileNumber}
                            </div>
                          )}
                        </td>
                        <td>{formatDateOnly(complaint.createdAt)}</td>
                        <td>
                          <StatusBadge status={complaint.status} />
                        </td>
                        <td>
                          <select
                            className="status-select"
                            value={complaint.status}
                            disabled={updatingId === complaint.id}
                            aria-label={`Update status for ${complaint.complaintId || complaint.id}`}
                            onChange={(e) =>
                              handleUpdateStatus(complaint.id, e.target.value)
                            }
                          >
                            {COMPLAINT_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => setSelectedComplaintId(complaint.id)}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* COMPLAINT DETAIL MODAL */}
      {selectedComplaint && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gov-admin-modal-title"
          onClick={() => setSelectedComplaintId(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="mono-pill">
                  {selectedComplaint.complaintId || selectedComplaint.id}
                </span>
                <h2 id="gov-admin-modal-title">{selectedComplaint.title}</h2>
              </div>
              <button
                className="modal-close"
                aria-label="Close complaint details"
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
                  <p>
                    {selectedComplaint.fullName ||
                      selectedComplaint.citizenName ||
                      'Not provided'}
                  </p>
                </div>
                <div>
                  <span className="detail-label">Email</span>
                  <p>{selectedComplaint.email || 'Not provided'}</p>
                </div>
                <div>
                  <span className="detail-label">Mobile Number</span>
                  <p>{selectedComplaint.mobileNumber || 'Not provided'}</p>
                </div>
                <div>
                  <span className="detail-label">Government Department</span>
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

              <div className="modal-update-box">
                <label htmlFor="modal-status-select">
                  Update Complaint Status
                </label>
                <div className="modal-update-controls">
                  <select
                    id="modal-status-select"
                    className="filter-select"
                    value={selectedComplaint.status}
                    disabled={updatingId === selectedComplaint.id}
                    onChange={(e) =>
                      handleUpdateStatus(selectedComplaint.id, e.target.value)
                    }
                  >
                    {COMPLAINT_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                  {updatingId === selectedComplaint.id && (
                    <span className="saving-text">Saving...</span>
                  )}
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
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

export default GovernmentAdminDashboard;
