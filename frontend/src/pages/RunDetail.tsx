import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '../api/client';
import type { RunDetail as RunDetailDto } from '../api/types';
import { Panel } from '../components/Panel';
import { StatusBadge } from '../components/StatusBadge';
import { RoleBadge } from '../components/RoleBadge';
import { ErrorBanner } from '../components/ErrorBanner';
import { formatDate, formatDuration } from '../common/format';
import { mapById, mapSupportsGambling, sizeLabel } from '../common/maps';
import styles from './RunDetail.module.css';

// The gamble only happens after a successful run, so an unsuccessful one has nothing to show.
function formatStoneNet(completed: boolean, net: number | null): string {
  if (!completed) {
    return 'N/A';
  }
  if (net == null) {
    return 'No Gamba';
  }
  return net > 0 ? `+${net}` : String(net);
}

/** specs/frontend/05-run-history.md — "/runs/:id". */
export function RunDetail() {
  const { id } = useParams<{ id: string }>();

  const runQuery = useQuery({
    queryKey: ['run', id],
    queryFn: () => api.get<RunDetailDto>(`/runs/${id}`),
    enabled: id != null,
    retry: (failureCount, error) => !(error instanceof ApiError && error.status === 404) && failureCount < 3,
  });

  if (runQuery.isLoading) {
    return <p>Loading…</p>;
  }

  if (runQuery.error instanceof ApiError && runQuery.error.status === 404) {
    return <p>Run not found.</p>;
  }

  if (!runQuery.data) {
    return <ErrorBanner error={runQuery.error} />;
  }

  const run = runQuery.data;
  // Role-less configs (every FoW size except the duo, and Domain of Anguish) carry no role for
  // anyone — drop the Role column, and skip the MVP/Failure-Reasons RoleBadges too (a name-mode
  // vote's winner still has role = null; showing "unresolved" next to their name would be wrong).
  const showRoles = run.participants.some((p) => p.role != null);
  // A dungeon duo runs a fixed 2-profession comp — the Professions column adds nothing, so hide it
  // for (dungeon, party_size 2). Every other role-less run still shows professions in place of a
  // Role column. Display-only; the API still returns primary/secondary_profession.
  const showProfessions =
    !(mapById(String(run.map_id))?.group === 'Dungeon' && run.party_size === 2);
  // The post-Dhuum stone gamble only exists in the Underworld.
  const showStones = mapSupportsGambling(String(run.map_id));

  return (
    <div>
      <h1>{run.map_name ?? `Map #${run.map_id}`}</h1>
      <Panel className={styles.header}>
        <span>{formatDate(run.utc_start)}</span>
        <span>{sizeLabel(run.party_size)}</span>
        <StatusBadge completed={run.completed} endReason={run.end_reason} />
        <span>{formatDuration(run.duration_ms)}</span>
      </Panel>

      <Panel className={styles.section}>
        <h2>Objectives</h2>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Status</th>
              <th>Start</th>
              <th>Done</th>
              <th>Duration</th>
            </tr>
          </thead>
          <tbody>
            {run.objectives.map((objective) => (
              <tr key={objective.sequence}>
                <td>{objective.sequence + 1}</td>
                <td>{objective.name}</td>
                <td>{['Not reached', 'In progress', 'Done'][objective.status] ?? objective.status}</td>
                <td>{formatDuration(objective.start_ms)}</td>
                <td>{formatDuration(objective.done_ms)}</td>
                <td>{formatDuration(objective.duration_ms)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      {run.failure_reasons.length > 0 && (
        <Panel className={styles.section}>
          <h2>Failure Reasons</h2>
          <ul>
            {run.failure_reasons.map((reason, index) => (
              <li key={index}>
                {reason.nobody ? (
                  'Nobody'
                ) : (
                  <>
                    {reason.display_name} {showRoles && <RoleBadge role={reason.role} />}
                  </>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {run.mvp_award && (
        <Panel className={styles.section}>
          <h2>MVP</h2>
          {run.mvp_award.nobody ? (
            'Nobody'
          ) : (
            <>
              {run.mvp_award.display_name} {showRoles && <RoleBadge role={run.mvp_award.role} />}
            </>
          )}
        </Panel>
      )}

      <Panel className={styles.section}>
        <h2>Participants</h2>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              {showProfessions && <th>Professions</th>}
              {showRoles && <th>Role</th>}
              <th>Deaths</th>
              {showStones && <th>Stones</th>}
            </tr>
          </thead>
          <tbody>
            {run.participants.map((participant) => (
              <tr key={participant.party_index}>
                <td
                  className={participant.character_id == null ? styles.unlinked : undefined}
                  title={participant.character_id == null ? 'This character has not been claimed by any user' : undefined}
                >
                  {participant.character_name ?? participant.raw_name}
                </td>
                {showProfessions && (
                  <td>
                    {participant.primary_profession}
                    {participant.secondary_profession ? ` / ${participant.secondary_profession}` : ''}
                  </td>
                )}
                {showRoles && (
                  <td>
                    <RoleBadge role={participant.role} />
                  </td>
                )}
                <td>{participant.deaths}</td>
                {showStones && <td>{formatStoneNet(run.completed, participant.gambling_stone_net)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
