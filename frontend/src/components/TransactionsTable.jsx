import { useState, useEffect } from 'react'
import axios from 'axios'

const API = 'http://localhost:4000'

export default function TransactionsTable({ onUserClick }) {
  const [transactions, setTransactions] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState({
    type: '', status: '', currency: '', flagged: '',
    minAmount: '', maxAmount: '', search: '', sort: 'timestamp_desc'
  })

  const fetchTransactions = async () => {
    setLoading(true)
    try {
      const params = { page, limit: 50, ...filters }
      Object.keys(params).forEach(k => params[k] === '' && delete params[k])
      const res = await axios.get(`${API}/transactions`, { params })
      setTransactions(res.data.data)
      setTotal(res.data.total)
    } catch (err) {
      console.error(err)
    }
    setLoading(false)
  }

  useEffect(() => { fetchTransactions() }, [page, filters])

  const handleFilter = (e) => {
    setFilters(f => ({ ...f, [e.target.name]: e.target.value }))
    setPage(1)
  }

  return (
    <div className="table-container">
      <div className="filters">
        <input name="search" placeholder="Search ID or description..." onChange={handleFilter} />
        <select name="type" onChange={handleFilter}>
          <option value="">All Types</option>
          {['CREDIT','DEBIT','TRANSFER','PAYMENT','REFUND'].map(t => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <select name="status" onChange={handleFilter}>
          <option value="">All Status</option>
          {['COMPLETED','PENDING','FAILED','FLAGGED'].map(s => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select name="currency" onChange={handleFilter}>
          <option value="">All Currencies</option>
          {['USD','EUR','GBP','INR','AED'].map(c => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select name="flagged" onChange={handleFilter}>
          <option value="">All</option>
          <option value="true">Flagged Only</option>
          <option value="false">Not Flagged</option>
        </select>
        <input name="minAmount" type="number" placeholder="Min Amount" onChange={handleFilter} />
        <input name="maxAmount" type="number" placeholder="Max Amount" onChange={handleFilter} />
        <select name="sort" onChange={handleFilter}>
          <option value="timestamp_desc">Newest First</option>
          <option value="timestamp_asc">Oldest First</option>
          <option value="amount_desc">Amount High-Low</option>
          <option value="amount_asc">Amount Low-High</option>
        </select>
      </div>

      <div className="table-meta">
        Total: <strong>{total.toLocaleString()}</strong> transactions
        {loading && <span className="loading"> Loading...</span>}
      </div>

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Type</th>
              <th>Amount</th>
              <th>Currency</th>
              <th>Status</th>
              <th>Flagged</th>
              <th>Sender</th>
              <th>Receiver</th>
              <th>Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map(t => (
              <tr key={t.id} className={t.flagged ? 'flagged-row' : ''}>
                <td className="id-cell">{t.id?.slice(0, 8)}...</td>
                <td><span className={`badge badge-${t.type?.toLowerCase()}`}>{t.type}</span></td>
                <td>{parseFloat(t.amount).toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                <td>{t.currency}</td>
                <td><span className={`badge badge-${t.status?.toLowerCase()}`}>{t.status}</span></td>
                <td>{t.flagged ? '🚨' : '✅'}</td>
                <td>
                  <button className="link-btn" onClick={() => onUserClick(t.senderId)}>
                    {t.senderId?.slice(0, 8)}...
                  </button>
                </td>
                <td>
                  <button className="link-btn" onClick={() => onUserClick(t.receiverId)}>
                    {t.receiverId?.slice(0, 8)}...
                  </button>
                </td>
                <td>{new Date(t.timestamp).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <button onClick={() => setPage(p => Math.max(1, p-1))} disabled={page === 1}>← Prev</button>
        <span>Page {page}</span>
        <button onClick={() => setPage(p => p+1)} disabled={transactions.length < 50}>Next →</button>
      </div>
    </div>
  )
}