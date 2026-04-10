
import { useEffect, useRef, useState } from 'react'
import cytoscape from 'cytoscape'
import axios from 'axios'

const API = 'http://localhost:4000'

const EDGE_COLORS = {
  SENT_TO:        '#6366f1',
  SHARED_EMAIL:   '#f59e0b',
  SHARED_PHONE:   '#10b981',
  SHARED_ADDRESS: '#ef4444',
  SHARED_PAYMENT: '#8b5cf6',
  SAME_IP:        '#f97316',
  SAME_DEVICE:    '#06b6d4',
  SENT:           '#94a3b8',
  RECEIVED_BY:    '#94a3b8',
}

export default function GraphView({ userId: initialUserId }) {
  const cyRef = useRef(null)
  const cyInstance = useRef(null)
  const [inputId, setInputId] = useState(initialUserId || '')
  const [loading, setLoading] = useState(false)
  const [stats, setStats] = useState(null)
  const [error, setError] = useState(null)

  const loadGraph = async (id) => {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      const res = await axios.get(`${API}/relationships/graph/${id}?depth=1`)
      const { nodes, edges } = res.data

      if (!nodes || nodes.length === 0) {
        setError('No connections found for this user')
        setLoading(false)
        return
      }

      const elements = [
        ...nodes.map(n => ({
          data: {
            id: n.data.id,
            label: n.data.props?.name
              ? n.data.props.name.split(' ')[0]
              : n.data.id.slice(0, 6),
            type: n.data.label,
          }
        })),
        ...edges.map(e => ({
          data: {
            id: e.data.id,
            source: e.data.source,
            target: e.data.target,
            type: e.data.type,
            color: EDGE_COLORS[e.data.type] || '#94a3b8'
          }
        }))
      ]

      setStats({ nodes: nodes.length, edges: edges.length })

      // Destroy previous instance
      if (cyInstance.current) {
        cyInstance.current.destroy()
        cyInstance.current = null
      }

      // Small delay to ensure DOM is ready
      setTimeout(() => {
        if (!cyRef.current) return

        cyInstance.current = cytoscape({
          container: cyRef.current,
          elements,
          style: [
            {
              selector: 'node[type="User"]',
              style: {
                'background-color': '#6366f1',
                'label': 'data(label)',
                'color': '#ffffff',
                'font-size': '10px',
                'text-valign': 'center',
                'text-halign': 'center',
                'width': 45,
                'height': 45,
              }
            },
            {
              selector: 'node[type="Transaction"]',
              style: {
                'background-color': '#10b981',
                'label': 'data(label)',
                'color': '#ffffff',
                'font-size': '8px',
                'text-valign': 'center',
                'text-halign': 'center',
                'width': 30,
                'height': 30,
                'shape': 'rectangle',
              }
            },
            {
              selector: 'edge',
              style: {
                'width': 2,
                'line-color': 'data(color)',
                'target-arrow-color': 'data(color)',
                'target-arrow-shape': 'triangle',
                'curve-style': 'bezier',
                'font-size': '7px',
                'color': '#94a3b8',
              }
            },
          ],
          layout: {
            name: 'cose',
            animate: false,
            randomize: false,
            fit:true,
            padding:30,
            nodeRepulsion:5000,
            idealEdgeLength:80,
            componentSpacing:100,
            stop: function() {
              cyInstance.current.fit()
              cyInstance.current.center()
            }

            
          }
        })
      }, 100)

    } catch (err) {
      console.error(err)
      setError('Failed to load graph: ' + err.message)
    }
    setLoading(false)
  }

  const loadRandomUser = async () => {
    try {
      const page = Math.floor(Math.random() * 100) + 1
      const res = await axios.get(`${API}/users?limit=1&page=${page}`)
      if (res.data.data && res.data.data[0]) {
        const id = res.data.data[0].id
        setInputId(id)
        loadGraph(id)
      }
    } catch (err) {
      console.error(err)
    }
  }

  useEffect(() => {
    if (initialUserId) {
      setInputId(initialUserId)
      loadGraph(initialUserId)
    }
  }, [initialUserId])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <input
          value={inputId}
          onChange={e => setInputId(e.target.value)}
          placeholder="Enter User ID..."
          style={{
            flex: 1, maxWidth: '400px',
            background: '#1e293b', border: '1px solid #334155',
            color: '#e2e8f0', padding: '8px 12px',
            borderRadius: '6px', fontFamily: 'monospace'
          }}
        />
        <button
          onClick={() => loadGraph(inputId)}
          disabled={loading}
          style={{
            background: '#6366f1', border: 'none', color: '#fff',
            padding: '8px 16px', borderRadius: '6px', cursor: 'pointer'
          }}
        >
          {loading ? 'Loading...' : 'Load Graph'}
        </button>
        <button
          onClick={loadRandomUser}
          style={{
            background: '#0f766e', border: 'none', color: '#fff',
            padding: '8px 16px', borderRadius: '6px', cursor: 'pointer'
          }}
        >
          Random User
        </button>
      </div>

      {stats && (
        <div style={{ color: '#64748b', fontSize: '13px' }}>
          {stats.nodes} nodes · {stats.edges} edges
        </div>
      )}

      {error && (
        <div style={{ color: '#ef4444', fontSize: '13px' }}>{error}</div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '11px', color: '#94a3b8' }}>
        {Object.entries(EDGE_COLORS).slice(0, 7).map(([type, color]) => (
          <span key={type} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: color, display: 'inline-block' }}></span>
            {type}
          </span>
        ))}
      </div>

      <div
        ref={cyRef}
        style={{
          width: '100%',
          height: '600px',
          background: '#0f172a',
          border: '1px solid #334155',
          borderRadius: '8px',
        }}
      />
    </div>
  )
}