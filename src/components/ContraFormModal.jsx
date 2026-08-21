import { useState } from 'react'
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { useLanguage } from '../i18n/LanguageContext'

const todayStr = () => new Date().toISOString().slice(0, 10)

export default function ContraFormModal({ mode, voucher, branches, segments, onClose }) {
  const { t } = useLanguage()
  const isEdit = mode === 'edit'
  const initialKind = voucher?.contraKind || 'CashBank'

  const [kind, setKind] = useState(initialKind)
  const [form, setForm] = useState({
    date: voucher?.date || todayStr(),
    contraDirection: voucher?.contraDirection || 'CashToBank',
    amount: voucher?.amount || '',
    branchId: voucher?.branchId || '',
    fromBranchId: voucher?.fromBranchId || '',
    toBranchId: voucher?.toBranchId || '',
    segmentId: voucher?.segmentId || '',
    narration: voucher?.narration || '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSave = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.amount) return

    if (kind === 'CashBank') {
      if (!form.branchId) return
      setSaving(true)
      const branch = branches.find((b) => b.id === form.branchId)
      const payload = {
        type: 'Contra',
        contraKind: 'CashBank',
        contraDirection: form.contraDirection,
        date: form.date,
        amount: Number(form.amount),
        branchId: form.branchId,
        branchName: branch?.name || '',
        narration: form.narration,
      }
      if (isEdit) {
        await updateDoc(doc(db, 'vouchers', voucher.id), payload)
      } else {
        await addDoc(collection(db, 'vouchers'), { ...payload, createdAt: serverTimestamp() })
      }
      setSaving(false)
      onClose()
    } else {
      if (!form.fromBranchId || !form.toBranchId) return
      if (form.fromBranchId === form.toBranchId) { setError(t('sameBranchError')); return }
      setSaving(true)
      const fromBranch = branches.find((b) => b.id === form.fromBranchId)
      const toBranch = branches.find((b) => b.id === form.toBranchId)
      const segment = segments.find((s) => s.id === form.segmentId)
      const payload = {
        type: 'Contra',
        contraKind: 'FundTransfer',
        date: form.date,
        amount: Number(form.amount),
        fromBranchId: form.fromBranchId,
        fromBranchName: fromBranch?.name || '',
        toBranchId: form.toBranchId,
        toBranchName: toBranch?.name || '',
        segmentId: form.segmentId || null,
        segmentName: segment?.name || null,
        narration: form.narration,
      }
      if (isEdit) {
        await updateDoc(doc(db, 'vouchers', voucher.id), payload)
      } else {
        await addDoc(collection(db, 'vouchers'), { ...payload, createdAt: serverTimestamp() })
      }
      setSaving(false)
      onClose()
    }
  }

  return (
    <div style={overlayStyle}>
      <div style={modalStyle} className="card">
        <h2>{isEdit ? (kind === 'CashBank' ? t('editContraEntry') : t('editFundTransfer')) : t('fundTransfer')}</h2>

        {!isEdit && (
          <div className="filter-row">
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="CashBank">{t('cashBankTransfer')}</option>
              <option value="FundTransfer">{t('branchFundTransferMode')}</option>
            </select>
          </div>
        )}

        {kind === 'CashBank' ? (
          <p style={{ fontSize: '0.8rem', color: '#6b6258' }}>{t('contraExplain')}</p>
        ) : (
          <p style={{ fontSize: '0.8rem', color: '#6b6258' }}>{t('fundTransferExplain')}</p>
        )}

        <form onSubmit={handleSave}>
          {kind === 'CashBank' ? (
            <>
              <label>{t('direction')}</label>
              <select value={form.contraDirection} onChange={(e) => setForm({ ...form, contraDirection: e.target.value })}>
                <option value="CashToBank">{t('cashDepositedIntoBank')}</option>
                <option value="BankToCash">{t('cashWithdrawnFromBank')}</option>
              </select>
            </>
          ) : (
            <div className="grid-2">
              <div>
                <label>{t('fromBranch')}</label>
                <select required value={form.fromBranchId} onChange={(e) => setForm({ ...form, fromBranchId: e.target.value })}>
                  <option value="">{t('selectBranch')}</option>
                  {branches.filter((b) => b.active !== false).map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label>{t('toBranch')}</label>
                <select required value={form.toBranchId} onChange={(e) => setForm({ ...form, toBranchId: e.target.value })}>
                  <option value="">{t('selectBranch')}</option>
                  {branches.filter((b) => b.active !== false).map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid-2">
            <div>
              <label>{t('date')}</label>
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div>
              <label>{t('amount')}</label>
              <input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </div>
          </div>

          {kind === 'CashBank' ? (
            <>
              <label>{t('branch')}</label>
              <select required value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                <option value="">{t('selectBranch')}</option>
                {branches.filter((b) => b.active !== false).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </>
          ) : (
            <>
              <label>{t('segment')} <span style={{ fontWeight: 400, color: '#6b6258' }}>({t('optional')})</span></label>
              <select value={form.segmentId} onChange={(e) => setForm({ ...form, segmentId: e.target.value })}>
                <option value="">{t('generalNoSegment')}</option>
                {segments.filter((s) => s.active !== false).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </>
          )}

          <label>{t('narration')}</label>
          <textarea rows="2" value={form.narration} onChange={(e) => setForm({ ...form, narration: e.target.value })} />

          {error && <div className="error-text">{error}</div>}

          <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            <button className="primary" type="submit" disabled={saving}>
              {saving ? t('saving') : isEdit ? t('saveChanges') : (kind === 'CashBank' ? t('addContraEntry') : t('addFundTransferBtn'))}
            </button>
            <button className="secondary" type="button" onClick={onClose}>{t('cancel')}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

const overlayStyle = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.45)',
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'center',
  padding: '20px',
  overflowY: 'auto',
  zIndex: 50,
}

const modalStyle = {
  width: '100%',
  maxWidth: 480,
  marginTop: 20,
  marginBottom: 20,
}
