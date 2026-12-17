import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';

const invoices = [
  { id: 'INV-1042', provider: 'Nusantara Fiber', amount: 'IDR 275,000', status: 'Paid' },
  { id: 'INV-1043', provider: 'MetroLink Networks', amount: 'IDR 350,000', status: 'Due soon' },
  { id: 'INV-1044', provider: 'Sagara Connect', amount: 'IDR 225,000', status: 'Awaiting review' },
];

export function TableDemo() {
  return (
    <Table>
      <TableCaption>Recent provider invoices for this workspace.</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Invoice</TableHead>
          <TableHead>Provider</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Amount</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {invoices.map((invoice) => (
          <TableRow key={invoice.id}>
            <TableCell className="font-medium">{invoice.id}</TableCell>
            <TableCell>{invoice.provider}</TableCell>
            <TableCell>{invoice.status}</TableCell>
            <TableCell className="text-right tabular-nums">{invoice.amount}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
