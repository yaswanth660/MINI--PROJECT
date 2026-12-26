export const COMPLAINT_STATUSES = [
  'Submitted',
  'Under Review',
  'In Progress',
  'Resolved'
];

export const COLLEGE_CATEGORIES = [
  'Infrastructure',
  'Academic',
  'Examination',
  'Hostel',
  'Transport',
  'Other'
];

export const GOVERNMENT_DEPARTMENTS = [
  'Water Supply & Sanitation',
  'Electricity & Power',
  'Roads & Infrastructure',
  'Healthcare & Hospitals',
  'Municipal Services',
  'Education',
  'Police & Public Safety',
  'Transport',
  'Revenue & Land',
  'Other'
];

export const GOVERNMENT_CATEGORIES = [
  'Service Delay',
  'Infrastructure Damage',
  'Corruption / Misconduct',
  'Billing / Fee Issue',
  'Public Safety',
  'Sanitation & Hygiene',
  'Water / Power Outage',
  'Other'
];

export function formatDateTime(timestamp) {
  if (!timestamp) return 'Just now';

  const date =
    typeof timestamp.toDate === 'function'
      ? timestamp.toDate()
      : timestamp instanceof Date
        ? timestamp
        : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return 'Not available';

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function formatDateOnly(timestamp) {
  if (!timestamp) return 'Just now';

  const date =
    typeof timestamp.toDate === 'function'
      ? timestamp.toDate()
      : timestamp instanceof Date
        ? timestamp
        : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return 'Not available';

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export function getStatusCounts(complaints) {
  return complaints.reduce(
    (acc, item) => {
      acc.total += 1;
      if (item.status === 'Submitted') acc.submitted += 1;
      else if (item.status === 'Under Review') acc.underReview += 1;
      else if (item.status === 'In Progress') acc.inProgress += 1;
      else if (item.status === 'Resolved') acc.resolved += 1;
      return acc;
    },
    {
      total: 0,
      submitted: 0,
      underReview: 0,
      inProgress: 0,
      resolved: 0
    }
  );
}

export function getFriendlyAuthError(error) {
  const code = error?.code || '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password. Please try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact the administrator.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection.';
    case 'permission-denied':
      return 'You do not have permission to access this resource. Please verify Firestore Security Rules.';
    default:
      return error?.message || 'An unexpected error occurred. Please try again.';
  }
}

export function getStatusClass(status) {
  switch (status) {
    case 'Submitted':
      return 'status-submitted';
    case 'Under Review':
      return 'status-review';
    case 'In Progress':
      return 'status-progress';
    case 'Resolved':
      return 'status-resolved';
    default:
      return 'status-submitted';
  }
}
