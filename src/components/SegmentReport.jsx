import { useMemo, useState } from 'react'
import { useCollection } from '../hooks/useCollection'
import PeriodFilter from './PeriodFilter'
import { resolvePeriod, defaultPeriodValue } from '../utils/financialYear'
import { useLanguage } from '../i18n/LanguageContext'

export default function SegmentReport() {
  const { t } = useLanguage()
  const { data: vouchers } = useCollection('vouchers')
  const { data: segments } = useCollection('segments')
  const { data: openingCashBankData } = useCollection('openingCashBank')
  const opening = openingCashBankData.find((d) => d.id === 'main')

  const [period, setPeriod] = useState(defaultPeriodValue())
  const { from, to, label } = resolvePeriod(period)

  const periodVouchers = useMemo(() => {
    return vouchers
      .filter((v) => v.type === 'Income' || (v.type === 'Expense' && v.category === 'Revenue'))
      .filter((v) => !from || v.date >= from)
      .filter((v) => !to || v.date <= to)
  }, [vouchers, from, to])

  // Columns: each active segment, plus "General" (no segment), plus Total
  const columns = useMemo(() => [...segments.filter((s) => s.active !== false), { id: '__general', name: t('generalNoSegment') }], [segments, t])

  const segmentKey = (v) => v.segmentId || '__general'

  const matrix = useMemo(() => {
    const buildMatrix = (type) => {
      const headNames = [...new Set(periodVouchers.filter((v) => v.type === type).map((v) => v.headName))].sort()
      return headNames.map((headName) => {
        const row = { head: headName, bySeg: {}, total: 0 }
        columns.forEach((s) => {
          const amt = periodVouchers
            .filter((v) => v.type === type && v.headName === headName && segmentKey(v) === s.id)
            .reduce((sum, v) => sum + v.amount, 0)
          row.bySeg[s.id] = amt
          row.total += amt
        })
        return row
      })
    }
    const incomeRows = buildMatrix('Income')
    const expenseRows = buildMatrix('Expense')
    const segTotals = (rowsArr) => {
      const totals = {}
      columns.forEach((s) => { totals[s.id] = rowsArr.reduce((sum, r) => sum + (r.bySeg[s.id] || 0), 0) })
      totals.total = rowsArr.reduce((sum, r) => sum + r.total, 0)
      return totals
    }
    return {
      incomeRows,
      expenseRows,
      incomeTotals: segTotals(incomeRows),
      expenseTotals: segTotals(expenseRows),
    }
  }, [periodVouchers, columns])

  return (
    <div>
      <div className="card">
        <h2>{t('segmentReportTitle')}</h2>
        <p style={{ fontSize: '0.8rem', color: '#6b6258' }}>{t('period')}: {label} ({from} to {to})</p>
        <p style={{ fontSize: '0.8rem', color: '#6b6258' }}>{t('segmentReportNote')}</p>
        <PeriodFilter vouchers={vouchers} openingDate={opening?.asOfDate} value={period} onChange={setPeriod} />

        <h3 style={{ fontSize: '0.85rem', color: 'var(--green)' }}>{t('income')}</h3>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>{t('head')}</th>
                {columns.map((s) => <th key={s.id}>{s.name}</th>)}
                <th>{t('total')}</th>
              </tr>
            </thead>
            <tbody>
              {matrix.incomeRows.map((r) => (
                <tr key={r.head}>
                  <td>{r.head}</td>
                  {columns.map((s) => <td key={s.id} className="income">{r.bySeg[s.id] ? r.bySeg[s.id].toLocaleString() : '-'}</td>)}
                  <td style={{ fontWeight: 600 }} className="income">{r.total.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ fontWeight: 700 }}>
                <td>{t('totalIncomeRow')}</td>
                {columns.map((s) => <td key={s.id}>{matrix.incomeTotals[s.id]?.toLocaleString() || 0}</td>)}
                <td>{matrix.incomeTotals.total?.toLocaleString() || 0}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {matrix.incomeRows.length === 0 && <p style={{ fontSize: '0.85rem', color: '#6b6258' }}>{t('noIncomeThisPeriod')}</p>}

        <h3 style={{ fontSize: '0.85rem', color: 'var(--red)', marginTop: 16 }}>{t('expenditure')}</h3>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>{t('head')}</th>
                {columns.map((s) => <th key={s.id}>{s.name}</th>)}
                <th>{t('total')}</th>
              </tr>
            </thead>
            <tbody>
              {matrix.expenseRows.map((r) => (
                <tr key={r.head}>
                  <td>{r.head}</td>
                  {columns.map((s) => <td key={s.id} className="expense">{r.bySeg[s.id] ? r.bySeg[s.id].toLocaleString() : '-'}</td>)}
                  <td style={{ fontWeight: 600 }} className="expense">{r.total.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ fontWeight: 700 }}>
                <td>{t('totalExpenditureRow')}</td>
                {columns.map((s) => <td key={s.id}>{matrix.expenseTotals[s.id]?.toLocaleString() || 0}</td>)}
                <td>{matrix.expenseTotals.total?.toLocaleString() || 0}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {matrix.expenseRows.length === 0 && <p style={{ fontSize: '0.85rem', color: '#6b6258' }}>{t('noExpenditureThisPeriod')}</p>}

        <table style={{ marginTop: 16 }}>
          <thead>
            <tr>
              <th>{t('netSurplus')}</th>
              {columns.map((s) => <th key={s.id}>{s.name}</th>)}
              <th>{t('total')}</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ fontWeight: 700 }}>
              <td>{t('netRow')}</td>
              {columns.map((s) => {
                const net = (matrix.incomeTotals[s.id] || 0) - (matrix.expenseTotals[s.id] || 0)
                return <td key={s.id} className={net >= 0 ? 'income' : 'expense'}>{net.toLocaleString()}</td>
              })}
              <td>{((matrix.incomeTotals.total || 0) - (matrix.expenseTotals.total || 0)).toLocaleString()}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}
