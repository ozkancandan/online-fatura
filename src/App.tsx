import { useMemo, useRef, useState } from 'react'

type Party = {
  name: string
  address: string
  taxId: string
  phone: string
  email: string
}

type Item = {
  description: string
  quantity: number
  unitPrice: number
  vatRate: number
}

const locales = {
  tr: {
    h1: 'Online Fatura Oluşturma',
    proformaHow: 'Proforma Fatura Nasıl Oluşturulur?',
    advantages: 'Online Fatura Aracının Avantajları',
    faq: 'Sıkça Sorulan Sorular (FAQ)',
    invoice: 'Fatura',
    proforma: 'Proforma',
    seller: 'Satıcı Bilgileri',
    buyer: 'Alıcı Bilgileri',
    name: 'Firma Adı/Ad Soyad',
    address: 'Adres',
    taxId: 'Vergi No / T.C.',
    phone: 'Telefon',
    email: 'E-posta',
    items: 'Ürün/Hizmet Satırları',
    description: 'Açıklama',
    quantity: 'Miktar',
    unitPrice: 'Birim Fiyat',
    vatRate: 'KDV (%)',
    lineTotal: 'Tutar',
    addRow: 'Satır Ekle',
    remove: 'Sil',
    subtotal: 'Ara Toplam',
    vat: 'KDV',
    total: 'Genel Toplam',
    createInvoice: 'Fatura oluştur',
    logo: 'Logo Yükle',
    save: 'Kaydet',
    emailSend: 'E-posta Gönder',
    lang: 'Dil',
    theme: 'Tema',
    note: 'Not',
    notePlaceholder: 'Faturada en altta görünecek notu yazın...',
  },
  en: {
    h1: 'Online Invoice Generator',
    proformaHow: 'How to Create a Proforma Invoice?',
    advantages: 'Advantages of the Online Invoice Tool',
    faq: 'Frequently Asked Questions (FAQ)',
    invoice: 'Invoice',
    proforma: 'Proforma',
    seller: 'Seller Details',
    buyer: 'Buyer Details',
    name: 'Company / Full Name',
    address: 'Address',
    taxId: 'Tax/VAT ID',
    phone: 'Phone',
    email: 'Email',
    items: 'Items/Services',
    description: 'Description',
    quantity: 'Quantity',
    unitPrice: 'Unit Price',
    vatRate: 'VAT (%)',
    lineTotal: 'Amount',
    addRow: 'Add Row',
    remove: 'Remove',
    subtotal: 'Subtotal',
    vat: 'VAT',
    total: 'Total',
    createInvoice: 'Create invoice',
    logo: 'Upload Logo',
    save: 'Save',
    emailSend: 'Send Email',
    lang: 'Language',
    theme: 'Theme',
    note: 'Note',
    notePlaceholder: 'Write a note that will appear at the bottom of the invoice...',
  },
}

function useDarkMode() {
  const [enabled, setEnabled] = useState(true)
  const toggle = () => {
    setEnabled((prev) => {
      const next = !prev
      const root = document.documentElement
      root.classList.toggle('dark', next)
      return next
    })
  }
  return { enabled, toggle }
}

// Convert ArrayBuffer to base64 safely
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = ''
  const bytes = new Uint8Array(buffer)
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk)
    binary += String.fromCharCode.apply(null as unknown as number[], Array.from(slice))
  }
  return btoa(binary)
}

async function ensureTurkishFont(doc: any): Promise<string | null> {
  const fontName = 'DejaVuSans'
  try {
    // Already registered?
    // jsPDF doesn't expose a direct API to check, so we just attempt to add; if duplicate it's fine.
    const res = await fetch('/fonts/DejaVuSans.ttf')
    if (!res.ok) return null
    const buf = await res.arrayBuffer()
    const base64 = arrayBufferToBase64(buf)
    doc.addFileToVFS('DejaVuSans.ttf', base64)
    doc.addFont('DejaVuSans.ttf', fontName, 'normal')
    doc.setFont(fontName, 'normal')
    return fontName
  } catch {
    return null
  }
}

function App() {
  const [lang, setLang] = useState<'tr' | 'en'>('tr')
  const t = locales[lang]
  const [type, setType] = useState<'invoice' | 'proforma'>('invoice')
  const [seller, setSeller] = useState<Party>({ name: '', address: '', taxId: '', phone: '', email: '' })
  const [buyer, setBuyer] = useState<Party>({ name: '', address: '', taxId: '', phone: '', email: '' })
  const [items, setItems] = useState<Item[]>([{ description: '', quantity: 1, unitPrice: 0, vatRate: 20 }])
  const [logoDataUrl, setLogoDataUrl] = useState<string>('')
  const [logoAspect, setLogoAspect] = useState<number | null>(null)
  const [note, setNote] = useState<string>('')
  const fileRef = useRef<HTMLInputElement>(null)
  const { enabled: darkEnabled, toggle: toggleDark } = useDarkMode()

  const totals = useMemo(() => {
    const subtotal = items.reduce((sum, it) => sum + it.quantity * it.unitPrice, 0)
    const vat = items.reduce((sum, it) => sum + (it.quantity * it.unitPrice) * (it.vatRate / 100), 0)
    const total = subtotal + vat
    return { subtotal, vat, total }
  }, [items])

  const onAddRow = () => setItems((prev) => [...prev, { description: '', quantity: 1, unitPrice: 0, vatRate: 20 }])
  const onRemoveRow = (idx: number) => setItems((prev) => prev.filter((_, i) => i !== idx))
  const onChangeItem = (idx: number, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)))

  const onUploadLogo = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result)
      setLogoDataUrl(dataUrl)
      const img = new Image()
      img.onload = () => {
        if (img.width && img.height) {
          setLogoAspect(img.width / img.height)
        }
      }
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  }

  const handleExportPdf = async () => {
    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF({ unit: 'pt', format: 'a4' })

    // Try embedding a Turkish-capable font from public/fonts
    const usedFont = await ensureTurkishFont(doc)
    if (!usedFont) {
      try { doc.setFont('times', 'normal') } catch {}
    }

    const pageWidth = doc.internal.pageSize.getWidth()
    const margin = 40
    let y = margin

    if (logoDataUrl) {
      const logoW = 140
      const logoH = logoAspect ? logoW / logoAspect : 40
      try { doc.addImage(logoDataUrl, 'PNG', margin, y, logoW, logoH); } catch {}
      y += logoH + 12
    }

    // 50px top padding before title
    y += 50

    doc.setFontSize(18)
    doc.text(type === 'invoice' ? t.invoice : t.proforma, margin, y)
    y += 20

    const colGap = 30
    const colWidth = (pageWidth - margin * 2 - colGap) / 2
    const leftX = margin
    const rightX = margin + colWidth + colGap

    doc.setFontSize(12)
    doc.setFont(undefined, 'bold')
    doc.text(t.seller, leftX, y)
    doc.text(t.buyer, rightX, y)
    doc.setFont(undefined, 'normal')

    const lineH = 14
    const startY = y + 16

    let sy = startY
    doc.text(`${seller.name}`, leftX, sy); sy += lineH
    if (seller.address) { doc.text(`${seller.address}`, leftX, sy); sy += lineH }
    doc.text(`${t.taxId}: ${seller.taxId}`, leftX, sy); sy += lineH
    doc.text(`${t.phone}: ${seller.phone}`, leftX, sy); sy += lineH
    doc.text(`${t.email}: ${seller.email}`, leftX, sy)

    let by = startY
    doc.text(`${buyer.name}`, rightX, by); by += lineH
    if (buyer.address) { doc.text(`${buyer.address}`, rightX, by); by += lineH }
    doc.text(`${t.taxId}: ${buyer.taxId}`, rightX, by); by += lineH
    doc.text(`${t.phone}: ${buyer.phone}`, rightX, by); by += lineH
    doc.text(`${t.email}: ${buyer.email}`, rightX, by)

    y = Math.max(sy, by) + 20

    // 50px padding before items/description table
    y += 50

    doc.setFont(undefined, 'bold')
    doc.text(`${t.description}`, margin, y)
    doc.text(`${t.quantity}`, 260, y)
    doc.text(`${t.unitPrice}`, 330, y)
    doc.text(`${t.vatRate}`, 420, y)
    doc.text(`${t.lineTotal}`, 500, y)
    doc.setFont(undefined, 'normal')
    y += 10
    doc.line(margin, y, pageWidth - margin, y)
    y += 14

    items.forEach((it) => {
      const lineTotal = it.quantity * it.unitPrice * (1 + it.vatRate / 100)
      doc.text(it.description || '-', margin, y)
      doc.text(String(it.quantity), 260, y, { align: 'right' })
      doc.text(it.unitPrice.toFixed(2), 360, y, { align: 'right' })
      doc.text(`${it.vatRate}%`, 430, y)
      doc.text(lineTotal.toFixed(2), pageWidth - margin, y, { align: 'right' })
      y += 16
    })

    y += 10
    doc.line(340, y, pageWidth - margin, y)
    y += 18
    doc.text(`${t.subtotal}: ${totals.subtotal.toFixed(2)}`, pageWidth - margin, y, { align: 'right' }); y += 16
    doc.text(`${t.vat}: ${totals.vat.toFixed(2)}`, pageWidth - margin, y, { align: 'right' }); y += 16
    doc.text(`${t.total}: ${totals.total.toFixed(2)}`, pageWidth - margin, y, { align: 'right' })

    if (note.trim()) {
      y += 24
      doc.line(margin, y, pageWidth - margin, y)
      y += 18
      doc.setFont(undefined, 'bold')
      doc.text(`${t.note}:`, margin, y)
      doc.setFont(undefined, 'normal')
      const noteLines = doc.splitTextToSize(note, pageWidth - margin * 2)
      y += 16
      doc.text(noteLines, margin, y)
    }

    doc.save(`${type === 'invoice' ? 'fatura' : 'proforma'}-${Date.now()}.pdf`)
  }

  return (
    <div className="min-h-screen bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100">
      <header className="sticky top-0 z-10 border-b border-gray-200/50 dark:border-gray-800/60 bg-white/70 dark:bg-gray-900/70 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <h1 className="text-xl sm:text-2xl font-semibold">{t.h1}</h1>
          <div className="flex items-center gap-2">
            <select className="px-2 py-1 rounded border border-gray-300 bg-white dark:bg-gray-800" value={lang} onChange={(e) => setLang(e.target.value as 'tr' | 'en')}>
              <option value="tr">TR</option>
              <option value="en">EN</option>
            </select>
            <button onClick={toggleDark} className="px-3 py-1 rounded border border-gray-300 bg-white dark:bg-gray-800">
              {t.theme}: {darkEnabled ? 'Dark' : 'Light'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-8">
        <section className="flex flex-wrap items-center gap-3">
          <label className="text-sm font-medium">{t.invoice}/{t.proforma}</label>
          <div className="inline-flex rounded border border-gray-300 overflow-hidden">
            <button className={`px-3 py-1 ${type==='invoice'?'bg-gray-900 text-white dark:bg-white dark:text-gray-900':''}`} onClick={() => setType('invoice')}>{t.invoice}</button>
            <button className={`px-3 py-1 ${type==='proforma'?'bg-gray-900 text-white dark:bg-white dark:text-gray-900':''}`} onClick={() => setType('proforma')}>{t.proforma}</button>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files && onUploadLogo(e.target.files[0])} />
            <button className="px-3 py-2 rounded border border-gray-300" onClick={() => fileRef.current?.click()}>{t.logo}</button>
            {logoDataUrl && <img src={logoDataUrl} alt="logo" style={{ width: 120, height: logoAspect ? 120 / logoAspect : 'auto' }} className="rounded" />}
          </div>
        </section>

        <section className="grid md:grid-cols-2 gap-6">
          <Card title={t.seller}>
            <PartyForm value={seller} onChange={setSeller} t={t} />
          </Card>
          <Card title={t.buyer}>
            <PartyForm value={buyer} onChange={setBuyer} t={t} />
          </Card>
        </section>

        <section>
          <Card title={t.items}>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs uppercase text-gray-500">
                  <tr>
                    <th className="py-2 pr-3">{t.description}</th>
                    <th className="py-2 pr-3 w-28">{t.quantity}</th>
                    <th className="py-2 pr-3 w-32">{t.unitPrice}</th>
                    <th className="py-2 pr-3 w-24">{t.vatRate}</th>
                    <th className="py-2 pr-3 w-32 text-right">{t.lineTotal}</th>
                    <th className="py-2 w-16"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                  {items.map((it, idx) => {
                    const line = it.quantity * it.unitPrice * (1 + it.vatRate/100)
                    return (
                      <tr key={idx}>
                        <td className="py-2 pr-3">
                          <input className="w-full px-2 py-1 rounded border border-gray-300 bg-white dark:bg-gray-800" value={it.description} onChange={(e)=>onChangeItem(idx,{description:e.target.value})} placeholder={t.description} />
                        </td>
                        <td className="py-2 pr-3">
                          <input type="number" className="w-full px-2 py-1 rounded border border-gray-300 bg-white dark:bg-gray-800" value={it.quantity} onChange={(e)=>onChangeItem(idx,{quantity:Number(e.target.value)})} min={0} />
                        </td>
                        <td className="py-2 pr-3">
                          <input type="number" className="w-full px-2 py-1 rounded border border-gray-300 bg-white dark:bg-gray-800" value={it.unitPrice} onChange={(e)=>onChangeItem(idx,{unitPrice:Number(e.target.value)})} min={0} step="0.01" />
                        </td>
                        <td className="py-2 pr-3">
                          <input type="number" className="w-full px-2 py-1 rounded border border-gray-300 bg-white dark:bg-gray-800" value={it.vatRate} onChange={(e)=>onChangeItem(idx,{vatRate:Number(e.target.value)})} min={0} step="1" />
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">{line.toFixed(2)}</td>
                        <td className="py-2">
                          <button className="px-2 py-1 rounded border border-gray-300" onClick={()=>onRemoveRow(idx)}>{t.remove}</button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-3">
              <button className="px-3 py-2 rounded border border-gray-300" onClick={onAddRow}>{t.addRow}</button>
            </div>
          </Card>
        </section>

        <section className="grid md:grid-cols-2 gap-6 items-start">
          <div className="space-y-2">
            <h2 className="text-lg font-semibold">{t.proformaHow}</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              {lang==='tr' ? 'Satıcı ve alıcı bilgilerini doldurun, ürünleri ekleyin ve tek tıkla PDF indirin.' : 'Fill in seller/buyer, add items, and download PDF in one click.'}
            </p>
            <h2 className="text-lg font-semibold mt-4">{t.advantages}</h2>
            <ul className="list-disc list-inside text-sm text-gray-600 dark:text-gray-400">
              <li>SEO friendly, mobile-first, fast</li>
              <li>PDF export, logo upload</li>
              <li>Dark mode, TR/EN</li>
            </ul>
          </div>
          <Card title="Toplamlar">
            <div className="space-y-1 text-sm tabular-nums">
              <Row label={t.subtotal} value={totals.subtotal} />
              <Row label={t.vat} value={totals.vat} />
              <Row label={t.total} value={totals.total} bold />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="px-4 py-2 rounded bg-gray-900 text-white dark:bg-white dark:text-gray-900" onClick={handleExportPdf}>{t.createInvoice}</button>
            </div>
          </Card>
        </section>

        <section className="grid gap-2">
          <label className="text-sm font-medium" htmlFor="note">{t.note}</label>
          <textarea id="note" className="min-h-24 px-3 py-2 rounded border border-gray-300 bg-white dark:bg-gray-800" placeholder={t.notePlaceholder} value={note} onChange={(e)=>setNote(e.target.value)} />
        </section>

        <section className="py-6">
          <h2 className="text-lg font-semibold">{t.faq}</h2>
          <details className="mt-2">
            <summary className="cursor-pointer text-sm font-medium">{lang==='tr' ? 'Proforma ile fatura farkı nedir?' : 'What is the difference between proforma and invoice?'}</summary>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{lang==='tr' ? 'Proforma ön teklif niteliğindedir, resmi fatura değildir.' : 'Proforma is a preliminary document, not an official tax invoice.'}</p>
          </details>
        </section>
      </main>

      <footer className="py-8 text-center text-xs text-gray-500">
        © {new Date().getFullYear()} [Marka Adı]
      </footer>
    </div>
  )
}

function Card({ title, children }: { title?: string, children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-800 p-4 bg-white dark:bg-gray-950 shadow-sm">
      {title && <h3 className="text-base font-semibold mb-3">{title}</h3>}
      {children}
    </div>
  )
}

function PartyForm({ value, onChange, t }: { value: Party, onChange: (v: Party)=>void, t: any }) {
  const set = (patch: Partial<Party>) => onChange({ ...value, ...patch })
  return (
    <div className="grid grid-cols-1 gap-3">
      <input className="px-3 py-2 rounded border border-gray-300 bg-white dark:bg-gray-800" placeholder={t.name} value={value.name} onChange={(e)=>set({name:e.target.value})} />
      <input className="px-3 py-2 rounded border border-gray-300 bg-white dark:bg-gray-800" placeholder={t.address} value={value.address} onChange={(e)=>set({address:e.target.value})} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input className="px-3 py-2 rounded border border-gray-300 bg-white dark:bg-gray-800" placeholder={t.taxId} value={value.taxId} onChange={(e)=>set({taxId:e.target.value})} />
        <input className="px-3 py-2 rounded border border-gray-300 bg-white dark:bg-gray-800" placeholder={t.phone} value={value.phone} onChange={(e)=>set({phone:e.target.value})} />
        <input type="email" className="px-3 py-2 rounded border border-gray-300 bg-white dark:bg-gray-800" placeholder={t.email} value={value.email} onChange={(e)=>set({email:e.target.value})} />
      </div>
    </div>
  )
}

function Row({ label, value, bold=false }: { label: string, value: number, bold?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className={`text-sm ${bold ? 'font-semibold' : ''}`}>{label}</span>
      <span className={`text-sm ${bold ? 'font-semibold' : ''}`}>{value.toFixed(2)}</span>
    </div>
  )
}

export default App
