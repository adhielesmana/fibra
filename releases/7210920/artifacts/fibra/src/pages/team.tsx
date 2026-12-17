import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { ArrowLeft, Clock3, Mail, ShieldCheck, UserPlus, UsersRound } from "lucide-react";
import { Link, useLocation } from "wouter";
import {
  getListWorkspaceMembersQueryKey,
  useAcceptWorkspaceInvitation,
  useCreateWorkspaceInvitation,
  getGetWorkspaceBillingContactQueryKey,
  getGetWorkspaceBillingReminderScheduleQueryKey,
  useGetWorkspaceContext,
  useGetWorkspaceBillingContact,
  useGetWorkspaceBillingReminderSchedule,
  useListWorkspaceMembers,
  useRemoveWorkspaceBillingContact,
  useRevokeWorkspaceInvitation,
  useResendWorkspaceInvitation,
  useRequestWorkspaceBillingContact,
  useRemoveWorkspaceMember,
  useUpdateWorkspaceMemberRole,
  useUpdateWorkspaceBillingReminderSchedule,
} from "@workspace/api-client-react";

function errorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const response = (error as { response?: { data?: { error?: string } } }).response;
    if (response?.data?.error) return response.data.error;
  }
  return "That action could not be completed. Try again.";
}

function displayDate(value: string | Date): string {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

export function TeamPage() {
  const queryClient = useQueryClient();
  const workspace = useGetWorkspaceContext();
  const team = useListWorkspaceMembers();
  const invite = useCreateWorkspaceInvitation();
  const revoke = useRevokeWorkspaceInvitation();
  const resendInvitation = useResendWorkspaceInvitation();
  const updateMemberRole = useUpdateWorkspaceMemberRole();
  const removeMember = useRemoveWorkspaceMember();
  const managesBillingContact = workspace.data?.workspace?.kind === "isp" && workspace.data.role === "owner";
  const managesBillingReminders = workspace.data?.workspace?.kind === "isp"
    && (workspace.data.role === "owner" || workspace.data.role === "admin");
  const billingContact = useGetWorkspaceBillingContact({ query: { enabled: managesBillingContact } });
  const reminderScheduleQueryKey = [
    ...getGetWorkspaceBillingReminderScheduleQueryKey(),
    workspace.data?.workspace?.id,
  ];
  const reminderSchedule = useGetWorkspaceBillingReminderSchedule({
    query: {
      enabled: managesBillingReminders,
      queryKey: reminderScheduleQueryKey,
    },
  });
  const updateReminderSchedule = useUpdateWorkspaceBillingReminderSchedule();
  const requestBillingContact = useRequestWorkspaceBillingContact();
  const removeBillingContact = useRemoveWorkspaceBillingContact();
  const [email, setEmail] = useState("");
  const [billingEmail, setBillingEmail] = useState("");
  const [reminderCheckpoints, setReminderCheckpoints] = useState("-3, 0, 7, 14");
  const [reminderNotice, setReminderNotice] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [notice, setNotice] = useState("");
  const [invitationNotices, setInvitationNotices] = useState<Record<string, { message: string; error: boolean }>>({});
  const [memberNotice, setMemberNotice] = useState("");
  const [billingNotice, setBillingNotice] = useState(() => {
    const status = new URLSearchParams(window.location.search).get("billingContact");
    if (status === "verified") return "Billing email verified. Bank-transfer decisions will be sent there.";
    if (status === "invalid") return "This verification link is invalid, expired, or already used. Request a new one.";
    return "";
  });
  const canManage = workspace.data?.role === "owner" || workspace.data?.role === "admin";
  const isWorkspaceOwner = workspace.data?.role === "owner";
  const ownerCount = team.data?.members.filter((member) => member.role === "owner").length ?? 0;

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("billingContact")) return;
    url.searchParams.delete("billingContact");
    window.history.replaceState(null, "", url.toString());
  }, []);

  useEffect(() => {
    if (reminderSchedule.data) {
      setReminderCheckpoints(reminderSchedule.data.checkpoints.join(", "));
    }
  }, [reminderSchedule.data]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    invite.mutate(
      { data: { email, role } },
      {
        onSuccess: () => {
          setEmail("");
          setNotice("Invitation sent. It expires in seven days.");
          void queryClient.invalidateQueries({ queryKey: getListWorkspaceMembersQueryKey() });
        },
        onError: (error) => {
          setNotice(errorMessage(error));
          void queryClient.invalidateQueries({ queryKey: getListWorkspaceMembersQueryKey() });
        },
      },
    );
  }

  function submitBillingContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBillingNotice("");
    requestBillingContact.mutate(
      { data: { email: billingEmail } },
      {
        onSuccess: (result) => {
          setBillingEmail("");
          setBillingNotice(result.pendingEmail
            ? `Verification email sent to ${result.pendingEmail}. The current verified address stays active until the new one is confirmed.`
            : "That billing email is already verified.");
          void queryClient.invalidateQueries({ queryKey: getGetWorkspaceBillingContactQueryKey() });
        },
        onError: (error) => setBillingNotice(errorMessage(error)),
      },
    );
  }

  function clearBillingContact() {
    setBillingNotice("");
    removeBillingContact.mutate(undefined, {
      onSuccess: () => {
        setBillingNotice("Billing contact removed. Transfer decisions will go to verified workspace owners and administrators.");
        void queryClient.invalidateQueries({ queryKey: getGetWorkspaceBillingContactQueryKey() });
      },
      onError: (error) => setBillingNotice(errorMessage(error)),
    });
  }

  function submitReminderSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReminderNotice("");
    const rawCheckpoints = reminderCheckpoints.split(",").map((value) => value.trim());
    const parsedCheckpoints = rawCheckpoints.map((value) => Number(value));
    if (rawCheckpoints.some((value) => value === "" || !/^-?\d+$/.test(value))
      || parsedCheckpoints.some((value) => !Number.isSafeInteger(value))) {
      setReminderNotice("Enter whole-day offsets separated by commas.");
      return;
    }
    if (new Set(parsedCheckpoints).size !== parsedCheckpoints.length) {
      setReminderNotice("Each checkpoint must be unique.");
      return;
    }
    updateReminderSchedule.mutate(
      { data: { checkpoints: parsedCheckpoints } },
      {
        onSuccess: (result) => {
          setReminderCheckpoints(result.checkpoints.join(", "));
          setReminderNotice("Billing reminder schedule saved.");
          void queryClient.invalidateQueries({ queryKey: reminderScheduleQueryKey });
        },
        onError: (error) => setReminderNotice(errorMessage(error)),
      },
    );
  }

  function changeMemberRole(userId: string, nextRole: "admin" | "member") {
    setMemberNotice("");
    updateMemberRole.mutate(
      { userId, data: { role: nextRole } },
      {
        onSuccess: () => {
          setMemberNotice("Workspace role updated.");
          void queryClient.invalidateQueries({ queryKey: getListWorkspaceMembersQueryKey() });
        },
        onError: (error) => setMemberNotice(errorMessage(error)),
      },
    );
  }

  function removeWorkspaceMember(userId: string, email: string | null) {
    const label = email || "this member";
    if (!window.confirm(`Remove ${label} from this workspace? Their access to other workspaces will not change.`)) return;
    setMemberNotice("");
    removeMember.mutate(
      { userId },
      {
        onSuccess: () => {
          setMemberNotice(`${label} was removed from this workspace.`);
          void queryClient.invalidateQueries({ queryKey: getListWorkspaceMembersQueryKey() });
        },
        onError: (error) => setMemberNotice(errorMessage(error)),
      },
    );
  }

  return <div className="team-page">
    <div className="section-title">
      <div>
        <div className="eyebrow">WORKSPACE ACCESS</div>
        <h1>Team</h1>
        <p>Invite colleagues and control who can work in {workspace.data?.workspace?.name || "this workspace"}.</p>
      </div>
      <div className="team-count"><UsersRound size={16} /><span>{team.data?.members.length ?? 0} members</span></div>
    </div>

    {canManage && <section className="team-panel invite-panel">
      <div className="team-panel-heading"><div className="team-icon"><UserPlus size={17} /></div><div><h2>Invite a teammate</h2><p>They must accept using this email address.</p></div></div>
      <form className="invite-form" onSubmit={submit}>
        <label className="team-field"><span>Work email</span><input data-testid="input-invitation-email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" /></label>
        <label className="team-field"><span>Workspace role</span><select data-testid="select-invitation-role" value={role} onChange={(event) => setRole(event.target.value as "member" | "admin")}><option value="member">Member</option><option value="admin">Admin</option></select></label>
        <button className="btn btn-primary" data-testid="button-send-invitation" disabled={invite.isPending || !email.trim()} type="submit"><Mail size={15} />{invite.isPending ? "Sending…" : "Send invitation"}</button>
      </form>
      {notice && <p className={`team-notice ${invite.isError ? "team-notice-error" : ""}`} role="status">{notice}</p>}
      <p className="team-permission-note"><ShieldCheck size={14} /> Owners and admins can invite teammates. Members can view the team.</p>
    </section>}

    {managesBillingContact && <section className="team-panel">
      <div className="team-panel-heading"><div className="team-icon"><Mail size={17} /></div><div><h2>Billing email</h2><p>Bank-transfer decision notices go to this verified address.</p></div></div>
      <div className="billing-contact-content">
        {billingContact.isLoading
          ? <p className="billing-contact-status">Loading billing contact…</p>
          : billingContact.isError
            ? <p className="billing-contact-status team-error" role="alert">Could not load billing contact. Refresh and try again.</p>
            : <>
              <p className="billing-contact-status">
                {billingContact.data?.email
                  ? <>Verified contact: <strong>{billingContact.data.email}</strong></>
                  : <>No verified billing email. Notices go to verified workspace owners and administrators.</>}
              </p>
              {billingContact.data?.pendingEmail && <p className="billing-contact-pending" role="status">
                Waiting for <strong>{billingContact.data.pendingEmail}</strong> to confirm. The current verified contact remains active until then.
              </p>}
            </>}
        <form className="billing-contact-form" onSubmit={submitBillingContact}>
          <label className="team-field"><span>{billingContact.data?.email ? "Change billing email" : "Billing email address"}</span>
            <input type="email" required maxLength={254} value={billingEmail} onChange={(event) => setBillingEmail(event.target.value)} placeholder="billing@company.com" />
          </label>
          <button className="btn btn-primary" disabled={requestBillingContact.isPending || !billingEmail.trim()} type="submit">
            <Mail size={15} />{requestBillingContact.isPending ? "Sending…" : "Send verification"}
          </button>
        </form>
        {billingNotice && <p className={`team-notice ${requestBillingContact.isError || removeBillingContact.isError || billingNotice.includes("invalid or expired") || billingNotice.includes("requested recently") ? "team-notice-error" : ""}`} role="status">{billingNotice}</p>}
        {(billingContact.data?.email || billingContact.data?.pendingEmail) && <button className="billing-contact-remove" disabled={removeBillingContact.isPending} onClick={clearBillingContact}>
          {removeBillingContact.isPending ? "Removing…" : "Remove billing contact"}
        </button>}
      </div>
    </section>}

    {managesBillingReminders && <section className="team-panel">
      <div className="team-panel-heading"><div className="team-icon"><Clock3 size={17} /></div><div><h2>Billing reminders</h2><p>Choose when unpaid invoices trigger reminder emails.</p></div></div>
      <div className="billing-reminder-content">
        {reminderSchedule.isLoading
          ? <p className="billing-contact-status">Loading reminder schedule…</p>
          : reminderSchedule.isError
            ? <p className="billing-contact-status team-error" role="alert">Could not load the reminder schedule. Refresh and try again.</p>
            : <p className="billing-contact-status" data-testid="text-billing-reminder-schedule">
              Current checkpoints: <strong>{reminderSchedule.data?.checkpoints.map((day) => day === 0
                ? "due date"
                : day < 0
                  ? `${Math.abs(day)} day${Math.abs(day) === 1 ? "" : "s"} before`
                  : `${day} day${day === 1 ? "" : "s"} overdue`).join(", ")}</strong>
            </p>}
        <form className="billing-reminder-form" onSubmit={submitReminderSchedule}>
          <label className="team-field" htmlFor="billing-reminder-checkpoints">
            <span>Reminder checkpoints in days</span>
            <input
              id="billing-reminder-checkpoints"
              data-testid="input-billing-reminder-checkpoints"
              type="text"
              required
              value={reminderCheckpoints}
              onChange={(event) => setReminderCheckpoints(event.target.value)}
              placeholder="-3, 0, 7, 14"
              aria-describedby="billing-reminder-help"
            />
          </label>
          <button className="btn btn-primary" data-testid="button-save-billing-reminders" disabled={
            reminderSchedule.isLoading || reminderSchedule.isError || updateReminderSchedule.isPending
          } type="submit">
            {updateReminderSchedule.isPending ? "Saving…" : "Save schedule"}
          </button>
        </form>
        <p className="billing-reminder-help" id="billing-reminder-help">
          Use negative numbers for days before the due date, 0 for the due date, and positive numbers for overdue days. Use 1–20 unique checkpoints from 30 days before through 365 days overdue.
        </p>
        {reminderNotice && <p className={`team-notice ${updateReminderSchedule.isError ? "team-notice-error" : ""}`} role="status" data-testid="status-billing-reminders">{reminderNotice}</p>}
      </div>
    </section>}

    {team.isLoading ? <div className="team-panel team-loading">Loading workspace access…</div> : team.isError
      ? <div className="team-panel team-error" role="alert">Could not load team information. Refresh and try again.</div>
      : <>
        <section className="team-panel">
          <div className="team-panel-heading"><div className="team-icon"><UsersRound size={17} /></div><div><h2>Members</h2><p>People who can access this workspace.</p></div></div>
          <div className="team-list">
            {team.data?.members.map((member) => {
              const isLastOwner = member.role === "owner" && ownerCount <= 1;
              const isSelf = member.userId === workspace.data?.userId;
              return <div className="team-row" key={member.userId}>
                <div className="team-avatar">{(member.email?.[0] || member.userId[0] || "U").toUpperCase()}</div>
                <div className="team-person"><b>{member.email || "Fibra user"}</b><small>Joined {displayDate(member.joinedAt)}</small></div>
                {isWorkspaceOwner && member.role !== "owner"
                  ? <label className="team-member-role">
                    <span className="sr-only">Role for {member.email || "member"}</span>
                    <select
                      value={member.role}
                      aria-label={`Role for ${member.email || "member"}`}
                      disabled={updateMemberRole.isPending || removeMember.isPending}
                      onChange={(event) => changeMemberRole(member.userId, event.target.value as "admin" | "member")}
                    >
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                    </select>
                  </label>
                  : <span className={`team-role team-role-${member.role}`}>{member.role}</span>}
                {isWorkspaceOwner && !isSelf && <button
                  className="team-revoke"
                  disabled={isLastOwner || removeMember.isPending || updateMemberRole.isPending}
                  title={isLastOwner ? "The last workspace owner cannot be removed." : "Remove access to this workspace"}
                  onClick={() => removeWorkspaceMember(member.userId, member.email)}
                >
                  {removeMember.isPending ? "Removing…" : "Remove"}
                </button>}
              </div>;
            })}
          </div>
          {memberNotice && <p className={`team-notice ${updateMemberRole.isError || removeMember.isError ? "team-notice-error" : ""}`} role="status">{memberNotice}</p>}
        </section>
        <section className="team-panel">
          <div className="team-panel-heading"><div className="team-icon"><Mail size={17} /></div><div><h2>Invitations</h2><p>Invitations expire after seven days. Failed or expired invitations can be resent.</p></div></div>
          <div className="team-list">
            {!team.data?.invitations.length && <div className="team-empty">No invitations yet.</div>}
            {team.data?.invitations.map((item) => <div className="team-row" key={item.id}>
              <div className="team-avatar team-avatar-muted"><Mail size={14} /></div>
              <div className="team-person">
                <b data-testid={`text-invitation-email-${item.id}`}>{item.email}</b>
                <small><Clock3 size={12} /> Expires {displayDate(item.expiresAt)}</small>
                {invitationNotices[item.id] && <small
                  className={`invitation-result ${invitationNotices[item.id].error ? "invitation-result-error" : ""}`}
                  data-testid={`status-invitation-result-${item.id}`}
                  role="status"
                >{invitationNotices[item.id].message}</small>}
              </div>
              <span className={`team-role team-role-${item.status}`} data-testid={`status-invitation-${item.id}`}>{item.status.replace("_", " ")}</span>
              {canManage && (item.status === "expired" || item.status === "delivery_failed") && <button
                className="team-revoke"
                data-testid={`button-resend-invitation-${item.id}`}
                disabled={resendInvitation.isPending}
                onClick={() => {
                  setInvitationNotices((current) => {
                    const next = { ...current };
                    delete next[item.id];
                    return next;
                  });
                  resendInvitation.mutate({ id: item.id }, {
                    onSuccess: () => {
                      setInvitationNotices((current) => ({
                        ...current,
                        [item.id]: { message: "Invitation resent. The new link expires in seven days.", error: false },
                      }));
                      void queryClient.invalidateQueries({ queryKey: getListWorkspaceMembersQueryKey() });
                    },
                    onError: (error) => {
                      setInvitationNotices((current) => ({
                        ...current,
                        [item.id]: { message: errorMessage(error), error: true },
                      }));
                      void queryClient.invalidateQueries({ queryKey: getListWorkspaceMembersQueryKey() });
                    },
                  });
                }}
              >{resendInvitation.isPending && resendInvitation.variables?.id === item.id ? "Resending…" : "Resend"}</button>}
              {canManage && item.status === "pending" && <button className="team-revoke" data-testid={`button-revoke-invitation-${item.id}`} disabled={revoke.isPending} onClick={() => revoke.mutate({ id: item.id }, {
                onSuccess: () => void queryClient.invalidateQueries({ queryKey: getListWorkspaceMembersQueryKey() }),
                onError: (error) => setNotice(errorMessage(error)),
              })}>Revoke</button>}
            </div>)}
          </div>
        </section>
      </>}
  </div>;
}

export function AcceptInvitationPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [token] = useState(() => new URLSearchParams(window.location.search).get("token") || "");
  const acceptance = useAcceptWorkspaceInvitation();

  useEffect(() => {
    if (!isLoaded) return;
    if (isSignedIn) {
      try { window.sessionStorage.removeItem("fibra-auth-redirect"); } catch { /* Storage may be disabled. */ }
      return;
    }
    try {
      window.sessionStorage.setItem("fibra-auth-redirect", `${window.location.origin}${window.location.pathname}${window.location.search}`);
    } catch {
      // The user can still sign in and open the original invitation link again.
    }
    setLocation("/sign-in");
  }, [isLoaded, isSignedIn, setLocation]);

  function accept() {
    if (!token) return;
    acceptance.mutate({ data: { token } }, {
      onSuccess: (result) => {
        window.localStorage.setItem("fibra-active-workspace-id", result.workspace.id);
        queryClient.clear();
        setLocation("/portal");
      },
    });
  }

  if (!isLoaded || (!isSignedIn && isLoaded)) return <main className="invitation-scene"><div className="invitation-card">Opening your invitation…</div></main>;
  return <main className="invitation-scene">
    <section className="invitation-card">
      <div className="invitation-mark"><Mail size={20} /></div>
      <div className="eyebrow">WORKSPACE INVITATION</div>
      <h1>Join a Fibra team</h1>
      <p>Accept this invitation with the verified email address it was sent to.</p>
      {!token && <div className="team-notice team-notice-error" role="alert">This link is missing its invitation token.</div>}
      {acceptance.isError && <div className="team-notice team-notice-error" role="alert">{errorMessage(acceptance.error)}</div>}
      {acceptance.isSuccess && <div className="team-notice" role="status">Invitation accepted. Opening your workspace…</div>}
      <button className="btn btn-primary invitation-accept" onClick={accept} disabled={!token || acceptance.isPending || acceptance.isSuccess}>
        {acceptance.isPending ? "Accepting…" : "Accept invitation"}
      </button>
      <Link className="invitation-back" href="/portal"><ArrowLeft size={14} /> Back to Fibra</Link>
    </section>
  </main>;
}
