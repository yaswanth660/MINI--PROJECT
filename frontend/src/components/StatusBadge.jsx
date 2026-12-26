import { getStatusClass } from '../constants';

function StatusBadge({ status }) {
  const label = status || 'Submitted';
  return (
    <span className={`status-badge ${getStatusClass(label)}`}>
      {label}
    </span>
  );
}

export default StatusBadge;
