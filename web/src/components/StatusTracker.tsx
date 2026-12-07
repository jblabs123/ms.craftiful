import { STAGES, STATUS_LABELS, formatDateTime } from '@craftiful/shared';
import type { OrderStatus, StatusHistoryEntry } from '@craftiful/shared';

/** The stage tracker: Pending → Approved → In production → Ready to claim → Claimed (or Rejected). */
export function StatusTracker({ status, history }: { status: OrderStatus; history: StatusHistoryEntry[] }) {
  const when = (s: OrderStatus) => history.find((h) => h.to_status === s)?.created_at;

  if (status === 'rejected') {
    return (
      <ol className="tracker">
        <li className="done">
          <span className="dot" />
          <div>
            <strong>{STATUS_LABELS.pending}</strong>
            {when('pending') && <small>{formatDateTime(when('pending')!)}</small>}
          </div>
        </li>
        <li className="current rejected">
          <span className="dot" />
          <div>
            <strong>{STATUS_LABELS.rejected}</strong>
            {when('rejected') && <small>{formatDateTime(when('rejected')!)}</small>}
          </div>
        </li>
      </ol>
    );
  }

  const currentIndex = STAGES.indexOf(status);
  return (
    <ol className="tracker">
      {STAGES.map((stage, i) => {
        const state = i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'todo';
        const at = when(stage);
        return (
          <li key={stage} className={state}>
            <span className="dot">{state === 'done' || (stage === 'claimed' && state === 'current') ? '✓' : i + 1}</span>
            <div>
              <strong>{STATUS_LABELS[stage]}</strong>
              {at && <small>{formatDateTime(at)}</small>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
