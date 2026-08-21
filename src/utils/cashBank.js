// A normal voucher affects only one instrument (Cash, or Bank via Cheque/Bank
// Transfer/Online) based on its paymentMode.
//
// A Contra voucher (type: 'Contra') comes in two kinds:
// - contraKind 'CashBank' (or missing, for entries saved before Fund Transfer
//   existed): an internal transfer between cash and bank — it moves money
//   between the Cash Book and Bank Book running balances, in opposite
//   directions in each.
// - contraKind 'FundTransfer': money reassigned from one branch/segment to
//   another (e.g. Head Office funding the Kilinochchi building project).
//   Since the cash/bank stays within the organization, this never touches
//   the Cash Book or Bank Book — it only moves value between branch fund
//   balances (see branch.js branchFundDelta).
//
// Neither kind is ever counted in Trial Balance, Expenditure Analysis, or
// the Ledgers report — they are not income or expense.

function isCashBankContra(v) {
  return v.type === 'Contra' && (v.contraKind === 'CashBank' || !v.contraKind)
}

export function cashDelta(v) {
  if (isCashBankContra(v)) {
    return v.contraDirection === 'BankToCash' ? v.amount : -v.amount
  }
  if (v.type === 'Contra') return 0 // FundTransfer - doesn't touch cash/bank
  if (v.paymentMode !== 'Cash') return 0
  return v.type === 'Income' ? v.amount : -v.amount
}

export function bankDelta(v) {
  if (isCashBankContra(v)) {
    return v.contraDirection === 'CashToBank' ? v.amount : -v.amount
  }
  if (v.type === 'Contra') return 0 // FundTransfer - doesn't touch cash/bank
  if (v.paymentMode === 'Cash') return 0
  return v.type === 'Income' ? v.amount : -v.amount
}

export function isCashBookEntry(v) {
  return v.paymentMode === 'Cash' || isCashBankContra(v) || v.contraKind === 'FundTransfer'
}

export function isBankBookEntry(v) {
  return (v.paymentMode && v.paymentMode !== 'Cash') || isCashBankContra(v) || v.contraKind === 'FundTransfer'
}
