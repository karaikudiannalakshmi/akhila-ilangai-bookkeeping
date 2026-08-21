import { useMemo, useState } from 'react'
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore'
import * as XLSX from 'xlsx'
import { db } from '../firebase'
import { useCollection } from '../hooks/useCollection'
import { useLanguage } from '../i18n/LanguageContext'

const CATEGORIES = [
  ['Wooden', 'categoryWooden'],
  ['Electrical', 'categoryElectrical'],
  ['Vessels', 'categoryVessels'],
  ['Jewelry', 'categoryJewelry'],
  ['Land', 'categoryLand'],
  ['Building', 'categoryBuilding'],
  ['Other', 'categoryOther'],
]

function parseDateCell(value) {
  if (!value) return null
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  const s = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const d = new Date(s)
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10)
  return null
}

export default function AssetRegister() {
  const { t } = useLanguage()
  const { data: items } = useCollection('assetRegister')
  const { data: branches } = useCollection('branches')

  const [form, setForm] = useState({ name: '', category: 'Wooden', branchId: '', quantity: '', dateAcquired: '', notes: '' })
  const [branchFilter, setBranchFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState({})

  const [excelPreview, setExcelPreview] = useState(null) // { toImport, skipped }
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState(null)

  const categoryLookup = useMemo(() => {
    const map = {}
    CATEGORIES.forEach(([value, key]) => {
      map[value.toLowerCase()] = value
      map[t(key).toLowerCase()] = value
    })
    return map
  }, [t])

  const matchCategory = (raw) => {
    if (!raw) return 'Other'
    const key = String(raw).trim().toLowerCase()
    return categoryLookup[key] || 'Other'
  }

  const matchBranch = (raw) => {
    if (!raw) return null
    const key = String(raw).trim().toLowerCase()
    return branches.find((b) => b.name.toLowerCase() === key) ||
      branches.find((b) => b.name.toLowerCase().includes(key) || key.includes(b.name.toLowerCase())) ||
      null
  }

  const downloadTemplate = () => {
    const headerRow = ['Item Name', 'Category', 'Branch', 'Quantity', 'Date Acquired (YYYY-MM-DD)', 'Notes']
    const sampleRow = ['Example: Steel Almirah', 'Other', branches[0]?.name || 'Head Office - Colombo', 2, '2024-01-15', 'Office storage']
    const wsData = [headerRow, sampleRow]
    const ws = XLSX.utils.aoa_to_sheet(wsData)
    ws['!cols'] = [{ wch: 28 }, { wch: 16 }, { wch: 28 }, { wch: 10 }, { wch: 22 }, { wch: 28 }]

    const catNote = [['Valid Category values:'], ...CATEGORIES.map(([value, key]) => [`${value} (${t(key)})`])]
    const catWs = XLSX.utils.aoa_to_sheet(catNote)
    const branchNote = [['Valid Branch values:'], ...branches.map((b) => [b.name])]
    const branchWs = XLSX.utils.aoa_to_sheet(branchNote)

    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Assets')
    XLSX.utils.book_append_sheet(wb, catWs, 'Categories')
    XLSX.utils.book_append_sheet(wb, branchWs, 'Branches')
    XLSX.writeFile(wb, 'asset-register-template.xlsx')
  }

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImportResult(null)
    const buf = await file.arrayBuffer()
    const wb = XLSX.read(buf, { type: 'array', cellDates: true })
    const sheet = wb.Sheets[wb.SheetNames[0]]
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' })

    const toImport = []
    const skipped = []

    rows.forEach((row, i) => {
      const name = String(row['Item Name'] || '').trim()
      const branchRaw = row['Branch']
      const branch = matchBranch(branchRaw)
      if (!name) { skipped.push({ row: i + 2, reason: t('skippedNameMissing') }); return }
      if (!branch) { skipped.push({ row: i + 2, reason: `${t('skippedBranchNotFound')}: "${branchRaw}"` }); return }
      const category = matchCategory(row['Category'])
      const quantity = row['Quantity'] !== '' && row['Quantity'] != null ? Number(row['Quantity']) : null
      const dateAcquired = parseDateCell(row['Date Acquired (YYYY-MM-DD)'] || row['Date Acquired'])
      const notes = String(row['Notes'] || '').trim()
      toImport.push({ name, category, branchId: branch.id, branchName: branch.name, quantity, dateAcquired, notes })
    })

    setExcelPreview({ toImport, skipped })
    e.target.value = ''
  }

  const confirmImport = async () => {
    if (!excelPreview) return
    setImporting(true)
    for (const row of excelPreview.toImport) {
      await addDoc(collection(db, 'assetRegister'), {
        name: row.name,
        category: row.category,
        branchId: row.branchId,
        quantity: row.quantity,
        dateAcquired: row.dateAcquired,
        notes: row.notes,
      })
    }
    setImportResult({ count: excelPreview.toImport.length })
    setExcelPreview(null)
    setImporting(false)
  }

  const addItem = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.branchId) return
    await addDoc(collection(db, 'assetRegister'), {
      name: form.name,
      category: form.category,
      branchId: form.branchId,
      quantity: form.quantity ? Number(form.quantity) : null,
      dateAcquired: form.dateAcquired || null,
      notes: form.notes,
    })
    setForm({ name: '', category: 'Wooden', branchId: branches[0]?.id || '', quantity: '', dateAcquired: '', notes: '' })
  }

  const deleteItem = async (id) => {
    if (confirm(t('confirmDeleteAssetItem'))) await deleteDoc(doc(db, 'assetRegister', id))
  }

  const startEdit = (item) => {
    setEditingId(item.id)
    setEditForm({
      name: item.name,
      category: item.category,
      branchId: item.branchId,
      quantity: item.quantity ?? '',
      dateAcquired: item.dateAcquired || '',
      notes: item.notes || '',
    })
  }

  const saveEdit = async (id) => {
    if (!editForm.name.trim() || !editForm.branchId) return
    await updateDoc(doc(db, 'assetRegister', id), {
      name: editForm.name,
      category: editForm.category,
      branchId: editForm.branchId,
      quantity: editForm.quantity ? Number(editForm.quantity) : null,
      dateAcquired: editForm.dateAcquired || null,
      notes: editForm.notes,
    })
    setEditingId(null)
  }

  const filtered = useMemo(() => {
    return items
      .filter((i) => branchFilter === 'all' || i.branchId === branchFilter)
      .filter((i) => categoryFilter === 'all' || i.category === categoryFilter)
      .sort((a, b) => (a.category === b.category ? a.name.localeCompare(b.name) : a.category.localeCompare(b.category)))
  }, [items, branchFilter, categoryFilter])

  const categoryLabel = (cat) => t(CATEGORIES.find(([value]) => value === cat)?.[1] || 'categoryOther')

  return (
    <div>
      <div className="card">
        <h2>{t('assetRegisterTitle')}</h2>
        <p style={{ fontSize: '0.8rem', color: '#6b6258' }}>{t('assetRegisterNote')}</p>

        <form onSubmit={addItem}>
          <label>{t('itemNameLabel')}</label>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div className="grid-2">
            <div>
              <label>{t('assetCategory')}</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
              </select>
            </div>
            <div>
              <label>{t('branch')}</label>
              <select required value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                <option value="">{t('selectBranch')}</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid-2">
            <div>
              <label>{t('quantity')}</label>
              <input type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            </div>
            <div>
              <label>{t('acquired')}</label>
              <input type="date" value={form.dateAcquired} onChange={(e) => setForm({ ...form, dateAcquired: e.target.value })} />
            </div>
          </div>
          <label>{t('notesLabel')}</label>
          <textarea rows="2" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <button className="primary" type="submit">{t('addAssetItemBtn')}</button>
        </form>
      </div>

      <div className="card">
        <h2>{t('bulkUploadTitle')}</h2>
        <p style={{ fontSize: '0.8rem', color: '#6b6258' }}>{t('bulkUploadNote')}</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="secondary" type="button" onClick={downloadTemplate}>{t('downloadTemplateBtn')}</button>
          <label className="secondary" style={{ display: 'inline-block', cursor: 'pointer', padding: '8px 14px', borderRadius: 6, border: '1px solid var(--maroon)' }}>
            {t('chooseExcelFile')}
            <input type="file" accept=".xlsx,.xls" onChange={handleFileSelect} style={{ display: 'none' }} />
          </label>
        </div>
        {importResult && (
          <p style={{ color: 'var(--green)', fontSize: '0.85rem', marginTop: 8 }}>
            {t('importSuccessMsg').replace('{count}', importResult.count)}
          </p>
        )}

        {excelPreview && (
          <div style={{ marginTop: 14 }}>
            <h3 style={{ fontSize: '0.85rem' }}>{t('rowsToImport')} ({excelPreview.toImport.length})</h3>
            <table>
              <thead><tr><th>{t('itemNameLabel')}</th><th>{t('assetCategory')}</th><th>{t('branch')}</th><th>{t('quantity')}</th><th>{t('acquired')}</th></tr></thead>
              <tbody>
                {excelPreview.toImport.map((row, i) => (
                  <tr key={i}>
                    <td>{row.name}</td>
                    <td>{t(CATEGORIES.find(([v]) => v === row.category)?.[1])}</td>
                    <td>{row.branchName}</td>
                    <td>{row.quantity ?? '—'}</td>
                    <td>{row.dateAcquired || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {excelPreview.skipped.length > 0 && (
              <>
                <h3 style={{ fontSize: '0.85rem', color: 'var(--red)', marginTop: 10 }}>{t('rowsSkipped')} ({excelPreview.skipped.length})</h3>
                <table>
                  <thead><tr><th>{t('excelRow')}</th><th>{t('reason')}</th></tr></thead>
                  <tbody>
                    {excelPreview.skipped.map((s, i) => (
                      <tr key={i}><td>{s.row}</td><td className="error-text">{s.reason}</td></tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
              <button className="primary" type="button" disabled={importing || excelPreview.toImport.length === 0} onClick={confirmImport}>
                {importing ? t('saving') : t('confirmImportBtn').replace('{count}', excelPreview.toImport.length)}
              </button>
              <button className="secondary" type="button" onClick={() => setExcelPreview(null)}>{t('cancel')}</button>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <h2>{t('assetItemsTitle')} ({filtered.length})</h2>
        <div className="filter-row">
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">{t('allCategories')}</option>
            {CATEGORIES.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
          </select>
          <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
            <option value="all">{t('allBranches')}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>

        <table>
          <thead><tr><th>{t('itemNameLabel')}</th><th>{t('assetCategory')}</th><th>{t('branch')}</th><th>{t('quantity')}</th><th>{t('acquired')}</th><th>{t('notesLabel')}</th><th></th></tr></thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.id}>
                {editingId === item.id ? (
                  <>
                    <td><input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} /></td>
                    <td>
                      <select value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}>
                        {CATEGORIES.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
                      </select>
                    </td>
                    <td>
                      <select value={editForm.branchId} onChange={(e) => setEditForm({ ...editForm, branchId: e.target.value })}>
                        {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    </td>
                    <td><input type="number" value={editForm.quantity} onChange={(e) => setEditForm({ ...editForm, quantity: e.target.value })} /></td>
                    <td><input type="date" value={editForm.dateAcquired} onChange={(e) => setEditForm({ ...editForm, dateAcquired: e.target.value })} /></td>
                    <td><input value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} /></td>
                    <td>
                      <button className="secondary small-btn" onClick={() => saveEdit(item.id)}>{t('save')}</button>{' '}
                      <button className="secondary small-btn" onClick={() => setEditingId(null)}>{t('cancel')}</button>
                    </td>
                  </>
                ) : (
                  <>
                    <td>{item.name}</td>
                    <td>{categoryLabel(item.category)}</td>
                    <td>{branches.find((b) => b.id === item.branchId)?.name || '—'}</td>
                    <td>{item.quantity ?? '—'}</td>
                    <td>{item.dateAcquired || '—'}</td>
                    <td>{item.notes || '—'}</td>
                    <td>
                      <button className="secondary small-btn" onClick={() => startEdit(item)}>{t('edit')}</button>{' '}
                      <button className="secondary small-btn" onClick={() => deleteItem(item.id)}>{t('delete')}</button>
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <p style={{ fontSize: '0.85rem', color: '#6b6258' }}>{t('noAssetItems')}</p>}
      </div>
    </div>
  )
}
