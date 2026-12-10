import { useState, type FormEvent } from 'react';
import { useImportProviderInventory } from '@workspace/api-client-react';
import type { ProviderInventoryImportRecord } from '@workspace/api-client-react';
import { Upload } from 'lucide-react';

const SAMPLE = `[
  {
    "name": "ODP Kemang 01",
    "code": "ODP-KMG-001",
    "city": "Jakarta",
    "demarcationId": "00000000-0000-0000-0000-000000000000",
    "capacity": 8,
    "latitude": -6.21,
    "longitude": 106.82,
    "address": "Jl. Kemang Raya"
  }
]`;

export default function ProviderImportPage() {
  const imp = useImportProviderInventory();
  const [text, setText] = useState(SAMPLE);
  const [error, setError] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError('');
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setError('Invalid JSON.');
      return;
    }
    const records = Array.isArray(parsed) ? parsed : (parsed as { records?: unknown }).records;
    if (!Array.isArray(records)) {
      setError('Provide a JSON array of records, or an object with a "records" array.');
      return;
    }
    imp.mutate({ data: { records: records as ProviderInventoryImportRecord[] } });
  };

  const result = imp.data;

  return <div className="import-page">
    <div className="section-title">
      <div>
        <div className="eyebrow">PROVIDER / INVENTORY</div>
        <h1>Bulk import ODPs</h1>
        <p>Paste parsed ODP records. Each accepted row creates an ODP and its ports.</p>
      </div>
    </div>

    <form className="import-form" onSubmit={submit}>
      <label className="field"><span>Records (JSON)</span>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} spellCheck={false} />
      </label>
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={imp.isPending}>
        {imp.isPending ? 'Importing…' : 'Import ODPs'} <Upload size={15} />
      </button>
    </form>

    {result && (
      <div className="import-result">
        <p><b>{result.imported}</b> imported · <b>{result.rejected}</b> rejected</p>
        {result.errors.length > 0 && (
          <ul>
            {result.errors.slice(0, 50).map((e) => <li key={e.row}>Row {e.row}: {e.error}</li>)}
          </ul>
        )}
      </div>
    )}
  </div>;
}
