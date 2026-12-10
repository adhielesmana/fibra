import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListWorkspaceInvitationsQueryKey,
  useCreateWorkspaceInvitation,
  useListWorkspaceInvitations,
  useListWorkspaceMembers,
  useRevokeWorkspaceInvitation,
} from '@workspace/api-client-react';
import { Copy, Mail, ShieldCheck, Users } from 'lucide-react';

const ROLES = ['admin', 'member', 'viewer'] as const;
type Role = (typeof ROLES)[number];

function initials(value: string): string {
  return (value || '?').slice(0, 1).toUpperCase();
}

export default function TeamPage() {
  const qc = useQueryClient();
  const members = useListWorkspaceMembers();
  const invitations = useListWorkspaceInvitations();
  const create = useCreateWorkspaceInvitation();
  const revoke = useRevokeWorkspaceInvitation();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('member');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setToken('');
    create.mutate(
      { data: { email: email.trim(), role } },
      {
        onSuccess: (res) => {
          setToken(res.acceptToken);
          setEmail('');
          void qc.invalidateQueries({ queryKey: getListWorkspaceInvitationsQueryKey() });
        },
        onError: () => setError('Could not create the invitation. A pending invite may already exist for this email.'),
      },
    );
  };

  return <div className="team-page">
    <div className="section-title">
      <div>
        <div className="eyebrow">WORKSPACE / TEAM</div>
        <h1>Team</h1>
        <p>Manage members and invite teammates into this workspace.</p>
      </div>
    </div>

    <div className="team-grid">
      <section className="team-panel">
        <div className="team-panel-head"><Users size={16} /><b>Members</b></div>
        {members.isLoading && <p className="team-note">Loading members…</p>}
        {members.isError && <p className="form-error">Members could not be loaded.</p>}
        {(members.data ?? []).map((m) => (
          <div key={m.userId} className="team-row">
            <span className="team-avatar">{initials(m.username || m.email)}</span>
            <span className="team-id"><b>{m.username}</b><small>{m.email}</small></span>
            <span className={`role-pill role-${m.role}`}>{m.role}</span>
          </div>
        ))}
      </section>

      <section className="team-panel">
        <div className="team-panel-head"><Mail size={16} /><b>Invite a teammate</b></div>
        <form className="team-form" onSubmit={submit}>
          <label className="field"><span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@example.com" required />
          </label>
          <label className="field"><span>Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <button className="btn btn-primary" type="submit" disabled={create.isPending || !email.includes('@')}>
            {create.isPending ? 'Creating…' : 'Create invite'}
          </button>
        </form>
        {error && <p className="form-error">{error}</p>}
        {token && (
          <div className="invite-token">
            <p>Share this one-time accept token with the invitee:</p>
            <code>{token}</code>
            <button type="button" className="btn btn-outline" onClick={() => void navigator.clipboard?.writeText(token)}>
              <Copy size={14} /> Copy
            </button>
          </div>
        )}

        <div className="team-panel-head team-panel-sub"><ShieldCheck size={16} /><b>Invitations</b></div>
        {!invitations.isLoading && (invitations.data ?? []).length === 0 && <p className="team-note">No invitations yet.</p>}
        {(invitations.data ?? []).map((inv) => (
          <div key={inv.id} className="team-row">
            <span className="team-id"><b>{inv.email}</b><small>{inv.role} · {inv.status}</small></span>
            {inv.status === 'pending' && (
              <button
                type="button"
                className="btn btn-quiet"
                disabled={revoke.isPending}
                onClick={() => revoke.mutate({ id: inv.id }, { onSuccess: () => void qc.invalidateQueries({ queryKey: getListWorkspaceInvitationsQueryKey() }) })}
              >
                Revoke
              </button>
            )}
          </div>
        ))}
      </section>
    </div>
  </div>;
}
