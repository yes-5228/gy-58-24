import { useEffect, useState } from 'react'
import { CheckCircle, DollarSign, ListChecks, XCircle } from 'lucide-react'
import { api } from '../api/client.js'

const statusLabel = {
  pending: '待审批',
  approved: '已通过',
  rejected: '已驳回',
}

const statusClass = {
  pending: 'pending',
  approved: 'approved',
  rejected: 'rejected',
}

export function PriceAdjustmentPanel({ slots, courtsById, preselectedSlot, onReviewed }) {
  const [adjustments, setAdjustments] = useState([])
  const [filter, setFilter] = useState('pending')
  const [submitSlotId, setSubmitSlotId] = useState('')
  const [proposedPrice, setProposedPrice] = useState('')
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (preselectedSlot) {
      setSubmitSlotId(String(preselectedSlot.id))
    }
  }, [preselectedSlot])

  async function loadAdjustments() {
    try {
      const data = await api.getPriceAdjustments(filter)
      setAdjustments(data)
    } catch (error) {
      setMessage(error.message)
    }
  }

  useEffect(() => {
    loadAdjustments()
  }, [filter])

  async function handleSubmit(event) {
    event.preventDefault()
    try {
      await api.createPriceAdjustment({
        slot_id: Number(submitSlotId),
        proposed_price: Number(proposedPrice),
        reason: reason.trim(),
      })
      setMessage('调价申请已提交，等待审批')
      setSubmitSlotId('')
      setProposedPrice('')
      setReason('')
      await loadAdjustments()
      if (onReviewed) onReviewed()
    } catch (error) {
      setMessage(error.message)
    }
  }

  async function handleReview(adjId, action) {
    try {
      await api.reviewPriceAdjustment(adjId, action)
      await loadAdjustments()
      if (onReviewed) onReviewed()
    } catch (error) {
      setMessage(error.message)
    }
  }

  const availableSlots = slots.filter((s) => s.status === 'available')
  const slotLabel = (slot) => {
    const court = courtsById[slot.court_id]
    return `${court?.name || '场地'} ${slot.date} ${slot.label} (¥${slot.price})`
  }

  return (
    <section className="panel adjustment-panel">
      <div className="section-title">
        <DollarSign size={18} />
        <h2>临时调价审批</h2>
      </div>

      <form className="form-grid" onSubmit={handleSubmit}>
        <label>
          选择时段
          <select value={submitSlotId} onChange={(e) => setSubmitSlotId(e.target.value)} required>
            <option value="">-- 请选择 --</option>
            {availableSlots.map((slot) => (
              <option key={slot.id} value={slot.id}>
                {slotLabel(slot)}
              </option>
            ))}
          </select>
        </label>
        <label>
          调整后价格 (¥)
          <input
            type="number"
            step="0.01"
            min="0.01"
            value={proposedPrice}
            onChange={(e) => setProposedPrice(e.target.value)}
            required
          />
        </label>
        <label>
          调价原因
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="请说明调价原因"
            required
          />
        </label>
        <button className="primary-action" type="submit">
          提交调价申请
        </button>
      </form>

      {message && <div className="notice">{message}</div>}

      <div className="section-title">
        <ListChecks size={18} />
        <h2>调价记录</h2>
      </div>

      <div className="adjustment-filter">
        {['pending', 'approved', 'rejected'].map((s) => (
          <button
            key={s}
            type="button"
            className={`tabs-filter-btn ${filter === s ? 'active' : ''}`}
            onClick={() => setFilter(s)}
          >
            {statusLabel[s]}
          </button>
        ))}
      </div>

      {adjustments.length === 0 ? (
        <div className="empty-state">暂无调价记录</div>
      ) : (
        <div className="adjustment-list">
          {adjustments.map((adj) => {
            const slot = slots.find((s) => s.id === adj.slot_id)
            const court = slot ? courtsById[slot.court_id] : null
            return (
              <div className="adjustment-item" key={adj.id}>
                <div className="adj-info">
                  <strong>
                    {court?.name || '场地'} · {slot?.date || ''} {slot?.label || ''}
                  </strong>
                  <span className="adj-prices">
                    ¥{adj.original_price} → ¥{adj.proposed_price}
                  </span>
                  <span className="adj-reason">{adj.reason}</span>
                </div>
                <div className="adj-actions">
                  <span className={`status-pill ${statusClass[adj.status]}`}>
                    {statusLabel[adj.status]}
                  </span>
                  {adj.status === 'pending' && (
                    <div className="row-actions">
                      <button
                        type="button"
                        title="通过"
                        onClick={() => handleReview(adj.id, 'approve')}
                      >
                        <CheckCircle size={16} />
                      </button>
                      <button
                        type="button"
                        title="驳回"
                        onClick={() => handleReview(adj.id, 'reject')}
                      >
                        <XCircle size={16} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
