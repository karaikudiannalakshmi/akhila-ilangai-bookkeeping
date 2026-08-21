import { useMemo, useState } from 'react'
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore'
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

export default function AssetRegister() {
  const { t } = useLanguage()
  const { data: items } = useCollection('assetRegister')
  const { data: branches } = useCollection('branches')

  const [form, setForm] = useState({ name: '', category: 'Wooden', branchId: '', quantity: '', dateAcquired: '', notes: '' })
  const [branchFilter, setBranchFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState({})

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
