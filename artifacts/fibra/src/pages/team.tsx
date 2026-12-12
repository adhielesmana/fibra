import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListWorkspaceInvitationsQueryKey,
  getListWorkspaceMembersQueryKey,
  useCreateWorkspaceInvitation,
  useListWorkspaceInvitations,
  useListWorkspaceMembers,
  useRemoveWorkspaceMember,
  useResendWorkspaceInvitation,
  useRevokeWorkspaceInvitation,
  useUpdateWorkspaceMemberRole,
} from '@workspace/api-client-react';
import { Copy, Mail, ShieldCheck, Trash2, Users } from 'lucide-react';

const INVITE_ROLES = ['admin', 'member', 'viewer'] as const;
const MEMBER_ROLES = ['owner', 'admin', 'member'] as const;
type InviteRole = (typeof INVITE_ROLES)[number];
type MemberRole = (typeof MEMBER_ROLES)[number];

function initials(value: string): string {
  return (value || '?').slice(0, 1).toUpperCase();
}

export default function TeamPage() {
  const qc = useQueryClient();
  const members = useListWorkspaceMembers();
  const invitations = useListWorkspaceInvitations();
  const create = useCreateWorkspaceInvitation();
  const revoke = useRevokeWorkspaceInvitation();
  const resend = useResendWorkspaceInvitation();
  const updateRole = useUpdateWorkspaceMemberRole();
  const removeMember = useRemoveWorkspaceMember();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InviteRole>('member');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [pendingAction, setPendingAction] = useState<string | null>(null);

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

  const handleRoleChange = (userId: string, nextRole: MemberRole) => {
    setPendingAction(userId);
    updateRole.mutate(
      { userId, data: { role: nextRole } },
      {
        onSuccess: () => {
          setPendingAction(null);
          void qc.invalidateQueries({ queryKey: getListWorkspaceMembersQueryKey() });
        },
        onError: () => {
          setPendingAction(null);
          setError('Could not change the member role.');
        },
      },
    );
  };

  const handleRemoveMember = (userId: string) => {
    if (!window.confirm('Remove this member from the workspace?')) return;
    setPendingAction(userId);
    removeMember.mutate(
      { userId },
      {
        onSuccess: () => {
          setPendingAction(null);
          void qc.invalidateQueries({ queryKey: getListWorkspaceMembersQueryKey() });
        },
        onError: () => {
          setPendingAction(null);
          setError('Could not remove the member.');
        },
      },
    );
  };

  const handleResend = (id: string) => {
    setPendingAction(id);
    resend.mutate(
      { id },
      {
        onSuccess: () => {
          setPendingAction(null);
          void qc.invalidateQueries({ queryKey: getListWorkspaceInvitationsQueryKey() });
        },
        onError: () => {
          setPendingAction(null);
          setError('Could not resend the invitation.');
        },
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

    {error && <p className="form-error">{error}</p>}

    <div className="team-grid">
      <section className="team-panel">
        <div className="team-panel-head"><Users size={16} /><b>Members</b></div>
        {members.isLoading && <p className="team-note">Loading members…</p>}
        {members.isError && <p className="form-error">Members could not be loaded.</p>}
        {(members.data ?? []).length === 0 && !members.isLoading && <p className="team-note">No members yet.</p>}
        {(members.data ?? []).map((m) => (
          <div key={m.userId} className="team-row">
            <span className="team-avatar">{initials(m.username || m.email)}</span>
            <span className="team-id"><b>{m.username}</b><small>{m.email}</small></span>
            <span className={`role-pill role-${m.role}`}>{m.role}</span>
            {m.role !== 'owner' && (
              <select
                value={m.role}
                onChange={(e) => handleRoleChange(m.userId, e.target.value as MemberRole)}
                disabled={updateRole.isPending || pendingAction === m.userId}
                className="role-select"
              >
                {MEMBER_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            )}
            {m.role !== 'owner' && (
              <button
                type="button"
                className="btn btn-danger btn-quiet"
                disabled={removeMember.isPending || pendingAction === m.userId}
                onClick={() => handleRemoveMember(m.userId)}
              >
                {removeMember.isPending && pendingAction === m.userId ? 'Removing…' : 'Remove'}
              </button>
            )}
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
            <select value={role} onChange={(e) => setRole(e.target.value as InviteRole)}>
              {INVITE_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <button className="btn btn-primary" type="submit" disabled={create.isPending || !email.includes('@')}>
            {create.isPending ? 'Creating…' : 'Create invite'}
          </button>
        </form>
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
              <>
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={revoke.isPending || pendingAction === inv.id}
                  onClick={() => revoke.mutate({ id: inv.id }, { onSuccess: () => void qc.invalidateQueries({ queryKey: getListWorkspaceInvitationsQueryKey() }) })}
                >
                  {revoke.isPending && pendingAction === inv.id ? 'Revoking…' : 'Revoke'}
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={resend.isPending || pendingAction === inv.id}
                  onClick={() => handleResend(inv.id)}
                >
                  {resend.isPending && pendingAction === inv.id ? 'Resending…' : 'Resend'}
                </button>
              </>
            )}
          </div>
        ))}
      </section>
    </div>
  </div>;
}
