import { COMPLAINT_STATUSES } from '../constants';

function StatusTimeline({ status }) {
  const currentIndex = Math.max(
    0,
    COMPLAINT_STATUSES.indexOf(status || 'Submitted')
  );

  return (
    <div className="status-timeline" aria-label="Complaint status progress">
      {COMPLAINT_STATUSES.map((step, index) => {
        const isCompleted = index < currentIndex;
        const isActive = index === currentIndex;
        const stateClass = isCompleted
          ? 'completed'
          : isActive
            ? 'active'
            : 'pending';

        return (
          <div className={`timeline-step ${stateClass}`} key={step}>
            <div className="timeline-dot">{isCompleted ? '✓' : index + 1}</div>
            <span className="timeline-label">{step}</span>
            {index < COMPLAINT_STATUSES.length - 1 && (
              <div
                className={`timeline-connector ${
                  index < currentIndex ? 'completed' : ''
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default StatusTimeline;
