import { useMemo, useState, Fragment } from 'react'
import { useCollection } from '../hooks/useCollection'
import PeriodFilter from './PeriodFilter'
import { resolvePeriod, defaultPeriodValue } from '../utils/financialYear'
import { resolveBranchId } from '../utils/branch'
import { sortHeads } from '../utils/headSort'
import { useLanguage } from '../i18n/LanguageContext'

export default function TrialBalanceReport() {
  const { t } = useLanguage()
  const { data: vouchers } = useCollection('vouchers')
  const { data: heads } = useCollection('coa')
  const { data: branches } = useCollection('branches')
  const { data: openingCashBankData } = useCollection('openingCashBank')
  const opening = openingCashBankData.find((d) => d.id === 'main')

  const [period, setPeriod] = useState(defaultPeriodValue())
  const [branchFilter, setBranchFilter] = useState('all')

  const { from, to, label } = resolvePeriod(period)

  const rows = useMemo(() => {
    const filtered = vouchers
      .filter((v) => v.type === 'Income' || v.type === 'Expense') // excludes Contra (cash/bank swaps and fund transfers)
      .filter((v) => !from || v.date >= from)
      .filter((v) => !to || v.date <= to)
      .filter((v) => branchFilter === 'all' || resolveBranchId(v) === branchFilter)

    const byHead = {}
    filtered.forEach((v) => {
      const key = v.headName
      if (!byHead[key]) byHead[key] = { headName: key, debit: 0, credit: 0 }
      if (v.type === 'Income') byHead[key].credit += v.amount
      else byHead[key].debit += v.amount
    })

    // Order rows using the same Income -> Expenses -> Assets -> Liabilities logic as the chart of accounts
    const headByName = {}
    heads.forEach((h) => { headByName[h.name] = h })
    const ordered = sortHeads(
      Object.keys(byHead).map((name) => headByName[name] || { name, type: byHead[name].credit > 0 ? 'Income' : 'Expense', category: 'Revenue' })
    )
    return ordered.map((h) => ({ ...byHead[h.name], head: h }))
  }, [vouchers, heads, from, to, branchFilter])

  const totalDebit = rows.reduce((s, r) => s + r.debit, 0)
  const totalCredit = rows.reduce((s, r) => s + r.credit, 0)

  const groupLabel = (h) => h.category === 'Liability' ? t('groupLiabilities') : h.category === 'Capital' ? t('groupAssets') : h.type === 'Income' ? t('groupIncome') : t('groupExpenses')

  return (
    <div className="card">
      <h2>{t('tab_trialbalancefull')}</h2>
      <p style={{ fontSize: '0.8rem', color: '#6b6258' }}>{t('trialBalanceNote')}</p>
      <p style={{ fontSize: '0.8rem', color: '#6b6258' }}>{t('period')}: {label} ({from} to {to})</p>
      <PeriodFilter vouchers={vouchers} openingDate={opening?.asOfDate} value={period} onChange={setPeriod} />
      <div className="filter-row">
        <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
          <option value="all">{t('allBranchesConsolidated')}</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      <table>
        <thead><tr><th>{t('head')}</th><th>{t('debit')}</th><th>{t('credit')}</th></tr></thead>
        <tbody>
          {rows.map((r, i) => {
            const label = groupLabel(r.head)
            const prevLabel = i > 0 ? groupLabel(rows[i - 1].head) : null
            return (
              <Fragment key={r.headName}>
                {label !== prevLabel && (
                  <tr key={`div-${label}`}>
                    <td colSpan={3} style={{ background: '#f5efe0', fontWeight: 700, fontSize: '0.75rem', color: 'var(--maroon)', textTransform: 'uppercase' }}>{label}</td>
                  </tr>
                )}
                <tr>
                  <td>{r.headName}</td>
                  <td className="expense">{r.debit ? r.debit.toLocaleString() : '-'}</td>
                  <td className="income">{r.credit ? r.credit.toLocaleString() : '-'}</td>
                </tr>
              </Fragment>
            )
          })}
        </tbody>
        <tfoot>
          <tr style={{ fontWeight: 700 }}>
            <td>{t('total')}</td>
            <td className="expense">{totalDebit.toLocaleString()}</td>
            <td className="income">{totalCredit.toLocaleString()}</td>
          </tr>
        </tfoot>
      </table>
      {rows.length === 0 && <p style={{ fontSize: '0.85rem', color: '#6b6258' }}>{t('noEntries')}</p>}
    </div>
  )
}
