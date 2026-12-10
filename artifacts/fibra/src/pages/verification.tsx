import { useEffect, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getGetWorkspaceKybQueryKey, useGetWorkspaceKyb, useSubmitWorkspaceKyb } from '@workspace/api-client-react';
import { ShieldCheck } from 'lucide-react';

export default function VerificationPage() {
  const qc = useQueryClient();
  const kyb = useGetWorkspaceKyb();
  const submitKyb = useSubmitWorkspaceKyb();
  const [legalName, setLegalName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [telecomLicense, setTelecomLicense] = useState('');
  const [asn, setAsn] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const d = kyb.data;
    if (!d) return;
    setLegalName(d.legalName ?? '');
    setRegistrationNumber(d.registrationNumber ?? '');
    setTaxNumber(d.taxNumber ?? '');
    setTelecomLicense(d.telecomLicense ?? '');
    setAsn(d.asn ?? '');
  }, [kyb.data]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError('');
    submitKyb.mutate(
      {
        data: {
          legalName: legalName.trim(),
          registrationNumber: registrationNumber.trim() || null,
          taxNumber: taxNumber.trim() || null,
          telecomLicense: telecomLicense.trim() || null,
          asn: asn.trim() || null,
        },
      },
      {
        onSuccess: () => void qc.invalidateQueries({ queryKey: getGetWorkspaceKybQueryKey() }),
        onError: () => setError('Could not submit verification. Check the details and try again.'),
      },
    );
  };

  const status = kyb.data?.kybStatus ?? 'draft';

  return <div className="verify-page">
    <div className="section-title">
      <div>
        <div className="eyebrow">WORKSPACE / VERIFICATION</div>
        <h1>Business verification</h1>
        <p>Submit your business details to unlock live coverage and direct billing.</p>
      </div>
      <div className="section-actions"><span className={`status status-${status}`}>{status}</span></div>
    </div>

    <form className="verify-form" onSubmit={submit}>
      <label className="field"><span>Legal name</span><input value={legalName} onChange={(e) => setLegalName(e.target.value)} required /></label>
      <label className="field"><span>Registration number</span><input value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} /></label>
      <label className="field"><span>Tax number (NPWP)</span><input value={taxNumber} onChange={(e) => setTaxNumber(e.target.value)} /></label>
      <label className="field"><span>Telecom license</span><input value={telecomLicense} onChange={(e) => setTelecomLicense(e.target.value)} /></label>
      <label className="field"><span>ASN</span><input value={asn} onChange={(e) => setAsn(e.target.value)} /></label>
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={submitKyb.isPending || legalName.trim().length < 2}>
        {submitKyb.isPending ? 'Submitting…' : 'Submit for review'} <ShieldCheck size={15} />
      </button>
    </form>
  </div>;
}
