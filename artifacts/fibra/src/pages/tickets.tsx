import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getListTicketsQueryKey, useCreateTicket, useListTickets } from '@workspace/api-client-react';
import { Bell, Plus, Signal } from 'lucide-react';
import { fetchOrders } from '@/lib/orders';

const SEVERITIES = ['P1', 'P2', 'P3'] as const;
type Severity = (typeof SEVERITIES)[number];

function formatDateTime(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

export default function TicketsPage() {
  const qc = useQueryClient();
  const tickets = useListTickets();
  const create = useCreateTicket();
  const orders = useQuery({ queryKey: ['orders'], queryFn: fetchOrders, refetchInterval: 30000 });

  const circuits = (orders.data ?? []).filter((o) => !['TERMINATED', 'CANCELLED', 'EXPIRED'].includes(o.status));

  const [orderId, setOrderId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<Severity>('P2');
  const [error, setError] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!orderId) {
      setError('Select the circuit this ticket is about.');
      return;
    }
    create.mutate(
      { data: { orderId, title: title.trim(), description: description.trim(), severity } },
      {
        onSuccess: () => {
          setTitle('');
          setDescription('');
          setSeverity('P2');
          setOrderId('');
          void qc.invalidateQueries({ queryKey: getListTicketsQueryKey() });
        },
        onError: () => setError('Could not open the ticket. Confirm the circuit belongs to this workspace.'),
      },
    );
  };

  const rows = tickets.data ?? [];

  return <div className="tickets-page">
    <div className="section-title">
      <div>
        <div className="eyebrow">OPERATIONS / TROUBLE TICKETS</div>
        <h1>Tickets</h1>
        <p>Open and track SLA-bound trouble tickets against active circuits.</p>
      </div>
    </div>

    <div className="tickets-grid">
      <form className="ticket-form" onSubmit={submit}>
        <div className="ticket-form-head"><Plus size={16} /><b>Open a ticket</b></div>
        <label className="field"><span>Circuit</span>
          <select value={orderId} onChange={(e) => setOrderId(e.target.value)}>
            <option value="">Select a circuit…</option>
            {circuits.map((o) => (
              <option key={o.id} value={o.id}>{o.circuitId} · {o.odpCode} · {o.status}</option>
            ))}
          </select>
        </label>
        <label className="field"><span>Severity</span>
          <select value={severity} onChange={(e) => setSeverity(e.target.value as Severity)}>
            {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="field"><span>Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. ONT loses LOS intermittently" maxLength={180} required />
        </label>
        <label className="field"><span>Description</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Symptoms, timeline, and what has been checked." rows={4} maxLength={4000} required />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={create.isPending || !orderId || title.trim().length < 3 || description.trim().length < 3}>
          {create.isPending ? 'Opening…' : 'Open ticket'}
        </button>
      </form>

      <div className="ticket-list">
        <div className="ticket-list-head"><Bell size={16} /><b>{rows.length} ticket{rows.length === 1 ? '' : 's'}</b></div>
        {tickets.isLoading && <p className="ticket-note">Loading tickets…</p>}
        {tickets.isError && <p className="form-error">Tickets could not be loaded.</p>}
        {!tickets.isLoading && rows.length === 0 && (
          <div className="ticket-empty"><Signal size={20} /><p>No tickets yet. Open one against an active circuit.</p></div>
        )}
        {rows.map((t) => (
          <article key={t.id} className="ticket-card">
            <div className="ticket-card-top">
              <span className={`ticket-sev sev-${t.severity.toLowerCase()}`}>{t.severity}</span>
              <b>{t.title}</b>
              <span className={`status status-${t.status}`}>{t.status}</span>
            </div>
            <p>{t.description}</p>
            <div className="ticket-meta">
              <span className="font-mono">{t.ticketNumber}</span>
              <span>SLA due {formatDateTime(t.slaDeadlineAt)}</span>
            </div>
          </article>
        ))}
      </div>
    </div>
  </div>;
}
