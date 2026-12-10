import { useState } from 'react';
import { useLocation } from 'wouter';
import { useAcceptWorkspaceInvitation } from '@workspace/api-client-react';
import { useAuth } from '@/lib/auth';
import { Check } from 'lucide-react';

export default function AcceptInvitationPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const [, setLocation] = useLocation();
  const token = new URLSearchParams(window.location.search).get('token') ?? '';
  const accept = useAcceptWorkspaceInvitation();
  const [error, setError] = useState('');

  const acceptNow = () => {
    setError('');
    accept.mutate(
      { data: { token } },
      {
        onSuccess: () => setLocation('/portal'),
        onError: () => setError('Could not accept the invitation. It may have expired or belong to another email.'),
      },
    );
  };

  return <div className="accept-page">
    <div className="accept-card">
      <h1>Join workspace</h1>
      {token ? <p>You were invited to join a Fibra workspace.</p> : <p>This invitation link is missing its token.</p>}
      {isLoaded && !isSignedIn && <p>Sign in with the invited email address to accept. <a href="/sign-in">Go to sign in</a></p>}
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-primary" disabled={!token || !isSignedIn || accept.isPending} onClick={acceptNow}>
        {accept.isPending ? 'Accepting…' : 'Accept invitation'} <Check size={15} />
      </button>
    </div>
  </div>;
}
