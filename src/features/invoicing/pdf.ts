import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatDate, formatMoney, formatPercent } from '@/lib/format'
import type { Client, Company, Invoice, InvoiceItem } from '@/lib/types'

export function downloadInvoicePdf(invoice: Invoice, items: InvoiceItem[], client: Client, company: Company) {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const right = 572
  // The built-in PDF fonts have no arrow glyph
  const safe = (text: string) => text.replaceAll('→', 'to')
  const lines = (values: (string | null | undefined)[], x: number, y: number) =>
    values.filter(Boolean).forEach((v, i) => doc.text(v!, x, y + i * 13))

  doc.setFillColor(14, 26, 46).rect(0, 0, 612, 8, 'F')
  doc.setFont('helvetica', 'bold').setFontSize(18).text(company.name, 40, 52)
  doc.setFont('helvetica', 'normal').setFontSize(9)
  lines([company.address, [company.city, company.province, company.postal_code].filter(Boolean).join(' '), company.phone, company.email,
    company.gst_hst_number ? `GST/HST No. ${company.gst_hst_number}` : null], 40, 70)
  doc.setFont('helvetica', 'bold').setFontSize(22).text(invoice.status === 'void' ? 'VOID INVOICE' : 'INVOICE', right, 52, { align: 'right' })
  doc.setFont('helvetica', 'normal').setFontSize(9)
  ;[`No. ${invoice.invoice_number}`, `Issued ${formatDate(invoice.issue_date)}`, `Due ${formatDate(invoice.due_date)}`,
    `Period ${formatDate(invoice.period_start)} to ${formatDate(invoice.period_end)}`].forEach((t, i) => doc.text(t, right, 70 + i * 13, { align: 'right' }))

  doc.setFont('helvetica', 'bold').text('Bill to', 40, 148)
  doc.setFont('helvetica', 'normal')
  lines([client.business_name, client.contact_name, client.address, [client.city, client.province].filter(Boolean).join(', '), client.email], 40, 162)

  autoTable(doc, {
    startY: 238,
    margin: { left: 40, right: 40 },
    head: [['Description', 'Loads', 'Price', 'Tax', 'Amount']],
    body: items.map((i) => [safe(i.description), String(i.quantity), formatMoney(i.unit_price),
      i.tax_type === 'zero_rated' ? '0%' : `${i.tax_type} ${formatPercent(i.tax_rate)}`, formatMoney(i.amount)]),
    styles: { fontSize: 8.5, cellPadding: 5, valign: 'middle' },
    headStyles: { fillColor: [14, 26, 46] },
    columnStyles: { 1: { halign: 'right', cellWidth: 38 }, 2: { halign: 'right', cellWidth: 68 }, 3: { cellWidth: 56 }, 4: { halign: 'right', cellWidth: 72 } },
    // Column alignment does not reach the headings on its own
    didParseCell: ({ section, column, cell }) => {
      if (section === 'head' && [1, 2, 4].includes(column.index)) cell.styles.halign = 'right'
    },
  })

  // One tax line per type and rate
  const taxes = new Map<string, number>()
  for (const item of items) {
    const label = item.tax_type === 'zero_rated' ? 'Zero-rated' : `${item.tax_type} ${formatPercent(item.tax_rate)}`
    taxes.set(label, (taxes.get(label) ?? 0) + Math.round(item.tax_amount * 100))
  }
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20
  const rows: [string, string][] = [['Subtotal', formatMoney(invoice.subtotal)], ...[...taxes].map(([k, v]) => [k, formatMoney(v / 100)] as [string, string]), ['Total (CAD)', formatMoney(invoice.total)]]
  if (invoice.amount_paid > 0) rows.push(['Paid', formatMoney(invoice.amount_paid)], ['Balance due', formatMoney((Math.round(invoice.total * 100) - Math.round(invoice.amount_paid * 100)) / 100)])
  if (y + rows.length * 16 > 740) {
    doc.addPage()
    y = 60
  }
  for (const [label, value] of rows) {
    doc.setFont('helvetica', label.startsWith('Total') || label === 'Balance due' ? 'bold' : 'normal').setFontSize(10)
    doc.text(label, 420, y)
    doc.text(value, right, y, { align: 'right' })
    y += 16
  }
  doc.save(`${invoice.invoice_number}.pdf`)
}
