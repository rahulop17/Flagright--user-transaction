import { useState } from 'react'
import TransactionsTable from './components/TransactionsTable'
import GraphView from './components/GraphView'
import './App.css'

function App() {
  const [activeTab, setActiveTab] = useState('transactions')
  const [selectedUserId, setSelectedUserId] = useState(null)

  return (
    <div className="app">
      <header className="header">
        <h1>🔍 Flagright — Transaction Graph</h1>
        <nav>
          <button
            className={activeTab === 'transactions' ? 'active' : ''}
            onClick={() => setActiveTab('transactions')}
          >
            Transactions
          </button>
          <button
            className={activeTab === 'graph' ? 'active' : ''}
            onClick={() => setActiveTab('graph')}
          >
            Graph View
          </button>
        </nav>
      </header>

      <main>
        {activeTab === 'transactions' ? (
          <TransactionsTable onUserClick={(id) => {
            setSelectedUserId(id)
            setActiveTab('graph')
          }} />
        ) : (
          <GraphView userId={selectedUserId} />
        )}
      </main>
    </div>
  )
}

export default App
