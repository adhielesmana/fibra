import { useEffect, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getGetProviderSettingsQueryKey, useGetProviderSettings, useUpdateProviderSettings } from '@workspace/api-client-react';
import { SlidersHorizontal } from 'lucide-react';

const PROVISIONING = ['MANUAL_NOC', 'AUTO_API'] as const;
const PAYMENT = ['fibra_managed', 'direct_to_provider'] as const;
const OLTS = ['', 'HUAWEI', 'ZTE', 'FIBERHOME', 'NOKIA'] as const;

export default function ProviderSettingsPage() {
  const qc = useQueryClient();
  const settings = useGetProviderSettings();
  const update = useUpdateProviderSettings();
  const [form, setForm] = useState({
    provisioningMode: 'MANUAL_NOC',
    paymentMode: 'fibra_managed',
    oltVendor: '',
    maxDropMeters: '250',
    reservationTtlHours: '48',
    capacityBuffer: '0',
    platformCommissionBps: '0',
    bankName: '',
    bankAccountName: '',
    bankAccountNumber: '',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    const d = settings.data;
    if (!d) return;
    setForm({
      provisioningMode: d.provisioningMode,
      paymentMode: d.paymentMode,
      oltVendor: d.oltVendor ?? '',
      maxDropMeters: String(d.maxDropMeters),
      reservationTtlHours: String(d.reservationTtlHours),
      capacityBuffer: String(d.capacityBuffer),
      platformCommissionBps: String(d.platformCommissionBps),
      bankName: d.bankName ?? '',
      bankAccountName: d.bankAccountName ?? '',
      bankAccountNumber: d.bankAccountNumber ?? '',
    });
  }, [settings.data]);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError('');
    update.mutate(
      {
        data: {
          provisioningMode: form.provisioningMode as (typeof PROVISIONING)[number],
          paymentMode: form.paymentMode as (typeof PAYMENT)[number],
          oltVendor: form.oltVendor || null,
          maxDropMeters: Number(form.maxDropMeters),
          reservationTtlHours: Number(form.reservationTtlHours),
          capacityBuffer: Number(form.capacityBuffer),
          platformCommissionBps: Number(form.platformCommissionBps),
          bankName: form.bankName.trim() || null,
          bankAccountName: form.bankAccountName.trim() || null,
          bankAccountNumber: form.bankAccountNumber.trim() || null,
        },
      },
      {
        onSuccess: () => void qc.invalidateQueries({ queryKey: getGetProviderSettingsQueryKey() }),
        onError: () => setError('Could not save settings. Check the numbers and bank details.'),
      },
    );
  };

  return <div className="settings-page">
    <div className="section-title">
      <div>
        <div className="eyebrow">PROVIDER / SETTINGS</div>
        <h1>Provider settings</h1>
        <p>Capacity limits, provisioning mode, commission, and payment preferences.</p>
      </div>
    </div>

    <form className="settings-form" onSubmit={submit}>
      <div className="settings-grid">
        <label className="field"><span>Provisioning mode</span>
          <select value={form.provisioningMode} onChange={set('provisioningMode')}>
            {PROVISIONING.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
        <label className="field"><span>OLT vendor</span>
          <select value={form.oltVendor} onChange={set('oltVendor')}>
            {OLTS.map((v) => <option key={v || 'none'} value={v}>{v || '—'}</option>)}
          </select>
        </label>
        <label className="field"><span>Max drop (m)</span><input type="number" min={1} max={5000} value={form.maxDropMeters} onChange={set('maxDropMeters')} /></label>
        <label className="field"><span>Reservation TTL (h)</span><input type="number" min={1} max={168} value={form.reservationTtlHours} onChange={set('reservationTtlHours')} /></label>
        <label className="field"><span>Capacity buffer</span><input type="number" min={0} max={32} value={form.capacityBuffer} onChange={set('capacityBuffer')} /></label>
        <label className="field"><span>Commission (bps)</span><input type="number" min={0} max={5000} value={form.platformCommissionBps} onChange={set('platformCommissionBps')} /></label>
        <label className="field"><span>Payment mode</span>
          <select value={form.paymentMode} onChange={set('paymentMode')}>
            {PAYMENT.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
      </div>
      <div className="settings-grid">
        <label className="field"><span>Bank name</span><input value={form.bankName} onChange={set('bankName')} /></label>
        <label className="field"><span>Account name</span><input value={form.bankAccountName} onChange={set('bankAccountName')} /></label>
        <label className="field"><span>Account number</span><input value={form.bankAccountNumber} onChange={set('bankAccountNumber')} /></label>
      </div>
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={update.isPending}>
        {update.isPending ? 'Saving…' : 'Save settings'} <SlidersHorizontal size={15} />
      </button>
    </form>
  </div>;
}
