import { Ban, Banknote, Download, ImageIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useConfirm } from '@/components/app/confirm'
import { FormSheet } from '@/components/app/FormSheet'
import { Details, EmptyState, Loading, PageHeader, Panel } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useClients, useCompany } from '@/features/loads/data'
import { cents } from '@/features/reports/aggregate'
import { backend } from '@/lib/backend'
import { DOCUMENT_TYPES, openFile, uploadFile } from '@/lib/files'
import { dateKey, formatDate, formatMoney, formatPercent } from '@/lib/format'
import { useAction, useList } from '@/lib/queries'
import type { Invoice, InvoiceItem, Payment } from '@/lib/types'
import { InvoiceStatus } from './InvoiceStatus'
import { downloadInvoicePdf } from './pdf'

export default function InvoiceDetail() {
  const { id } = useParams()
  const query = useList<Invoice>('v_invoices', { eq: { id } })
  const invoice = query.data?.find((i) => i.id === id)
  const items = useList<InvoiceItem>('invoice_items', { eq: { invoice_id: id }, order: { column: 'description' } })
  const payments = useList<Payment>('payments', { eq: { invoice_id: id }, order: { column: 'payment_date' } })
  const client = useClients().data?.find((c) => c.id === invoice?.client_id)
  const company = useCompany()
  const confirm = useConfirm()
  const [paying, setPaying] = useState(false)

  const pay = useAction(async ({ number, date, amount, file }: { number: string; date: string; amount: number; file?: File }) => {
    const path = file ? await uploadFile('cheques', file) : null
    return backend.rpc('record_payment', { p_invoice_id: id, p_cheque_number: number, p_payment_date: date, p_amount: amount, p_cheque_path: path })
  }, { success: 'Payment recorded' })
  const voidInvoice = useAction(() => backend.rpc('void_invoice', { p_invoice_id: id, p_reason: 'Voided from the invoice page' }), { success: 'Invoice voided. Its loads are back to Completed.' })

  if (query.isLoading) return <Loading />
  if (!invoice) return <EmptyState title="Invoice not found" />
  const balance = invoice.status === 'issued' ? (cents(invoice.total) - cents(invoice.amount_paid)) / 100 : 0

  return (
    <>
      <PageHeader title={`Invoice ${invoice.invoice_number}`}
        description={<span className="flex flex-wrap items-center gap-2"><InvoiceStatus invoice={invoice} /><Link className="text-link hover:underline" to={`/clients/${invoice.client_id}`}>{invoice.client_name}</Link><Link className="text-link hover:underline" to="/invoicing?tab=invoices">All invoices</Link></span>}
        actions={<>
          <Button variant="outline" disabled={!client || !company || !items.data} onClick={() => downloadInvoicePdf(invoice, items.data!, client!, company!)}><Download /> Download PDF</Button>
          {invoice.status === 'issued' && <Button onClick={() => setPaying(true)}><Banknote /> Record cheque</Button>}
          {invoice.status === 'issued' && !payments.data?.length && (
            <Button variant="ghost" disabled={voidInvoice.isPending} onClick={async () => {
              if (await confirm({ title: `Void ${invoice.invoice_number}?`, description: 'The invoice is kept for your records and its loads return to Completed.', action: 'Void invoice', destructive: true })) voidInvoice.mutate(undefined)
            }}><Ban /> Void</Button>
          )}
        </>} />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[2fr_1fr]">
        <Panel title="Loads">
          <Table>
            <TableHeader><TableRow><TableHead>Description</TableHead><TableHead className="text-right">Loads</TableHead><TableHead className="text-right">Price</TableHead><TableHead className="text-right">Tax</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
            <TableBody>
              {items.data?.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="min-w-64 whitespace-normal"><Link className="hover:underline" to={`/loads/${i.load_id}`}>{i.description}</Link></TableCell>
                  <TableCell className="text-right">{i.quantity}</TableCell>
                  <TableCell className="text-right">{formatMoney(i.unit_price)}</TableCell>
                  <TableCell className="text-right">{formatMoney(i.tax_amount)}<span className="text-muted-foreground block text-xs">{i.tax_type === 'zero_rated' ? 'Zero-rated' : `${i.tax_type} ${formatPercent(i.tax_rate)}`}</span></TableCell>
                  <TableCell className="text-right">{formatMoney(i.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <dl className="mt-4 ml-auto grid w-fit grid-cols-[auto_auto] gap-x-10 gap-y-1 text-sm tabular-nums">
            <dt className="text-muted-foreground">Subtotal</dt><dd className="text-right">{formatMoney(invoice.subtotal)}</dd>
            <dt className="text-muted-foreground">GST/HST</dt><dd className="text-right">{formatMoney(invoice.tax_total)}</dd>
            <dt className="font-semibold">Total</dt><dd className="text-right text-lg font-semibold" data-testid="invoice-total">{formatMoney(invoice.total)}</dd>
            <dt className="text-muted-foreground">Balance due</dt><dd className="text-right" data-testid="invoice-balance">{formatMoney(balance)}</dd>
          </dl>
        </Panel>
        <div className="space-y-4">
          <Panel title="Details">
            <Details items={[['Issued', formatDate(invoice.issue_date)], ['Due', formatDate(invoice.due_date)], ['Period from', formatDate(invoice.period_start)], ['Period to', formatDate(invoice.period_end)]]} />
          </Panel>
          <Panel title="Payments">
            {payments.data?.length ? (
              <ul className="divide-y text-sm">
                {payments.data.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                    <span><span className="font-medium">Cheque {p.cheque_number}</span><span className="text-muted-foreground block text-xs">{formatDate(p.payment_date)}</span></span>
                    <span className="flex items-center gap-2 tabular-nums">{formatMoney(p.amount)}
                      {p.cheque_path && <Button size="sm" variant="ghost" onClick={() => void openFile('cheques', p.cheque_path!)}><ImageIcon /> Image</Button>}</span>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No payments yet" />}
          </Panel>
        </div>
      </div>
      <FormSheet open={paying} onOpenChange={setPaying} title="Record cheque" description={`Balance due: ${formatMoney(balance)}`} saveLabel="Record payment"
        fields={[
          { name: 'number', label: 'Cheque number', required: true },
          { name: 'date', label: 'Payment date', type: 'date', required: true, default: dateKey() },
          { name: 'amount', label: 'Amount ($)', type: 'number', required: true, default: balance.toFixed(2), min: 0.01 },
          { name: 'file', label: 'Cheque image', type: 'file', accept: DOCUMENT_TYPES, wide: true },
        ]}
        onSave={(v, files) => pay.mutateAsync({ number: v.number as string, date: v.date as string, amount: v.amount as number, file: files.file })} />
    </>
  )
}
