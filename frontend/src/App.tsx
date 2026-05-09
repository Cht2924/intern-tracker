import { useState, useEffect } from 'react'
import ResumeBuilder, { ResumeExportPage } from './components/ResumeBuilder'

// Types
interface Interview {
  round: string
  date: string
  note: string
}

interface Application {
  id: string
  company: string
  position: string
  url: string
  salary: string
  status: string
  applyDate: string
  interviews: Interview[]
  note: string
  createdAt: string
  updatedAt: string
}

type StatusFilter = '全部' | '已投递' | '面试中' | '已拒绝' | '录用'

const STATUS_OPTIONS: StatusFilter[] = ['全部', '已投递', '面试中', '已拒绝', '录用']

// API
const API_URL = '/api/applications'

async function fetchApplications(): Promise<Application[]> {
  const res = await fetch(API_URL)
  return res.json()
}

async function createApplication(app: Omit<Application, 'id' | 'createdAt' | 'updatedAt'>): Promise<Application> {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(app),
  })
  return res.json()
}

async function updateApplication(id: string, app: Partial<Application>): Promise<Application> {
  const res = await fetch(`${API_URL}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(app),
  })
  return res.json()
}

async function deleteApplication(id: string): Promise<void> {
  await fetch(`${API_URL}/${id}`, { method: 'DELETE' })
}

// ApplicationForm Component
interface ApplicationFormProps {
  application?: Application
  onSubmit: (data: Omit<Application, 'id' | 'createdAt' | 'updatedAt'>) => void
  onCancel: () => void
}

function ApplicationForm({ application, onSubmit, onCancel }: ApplicationFormProps) {
  const [company, setCompany] = useState(application?.company || '')
  const [position, setPosition] = useState(application?.position || '')
  const [url, setUrl] = useState(application?.url || '')
  const [salary, setSalary] = useState(application?.salary || '')
  const [status, setStatus] = useState(application?.status || '已投递')
  const [applyDate, setApplyDate] = useState(application?.applyDate || new Date().toISOString().split('T')[0])
  const [note, setNote] = useState(application?.note || '')
  const [interviews, setInterviews] = useState<Interview[]>(application?.interviews || [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit({
      company,
      position,
      url,
      salary,
      status,
      applyDate,
      note,
      interviews,
    })
  }

  const addInterview = () => {
    setInterviews([...interviews, { round: '', date: '', note: '' }])
  }

  const removeInterview = (index: number) => {
    setInterviews(interviews.filter((_, i) => i !== index))
  }

  const updateInterview = (index: number, field: keyof Interview, value: string) => {
    const updated = [...interviews]
    updated[index] = { ...updated[index], [field]: value }
    setInterviews(updated)
  }

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{application ? '编辑投递' : '新增投递'}</h2>
          <button className="modal-close" onClick={onCancel}>&times;</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group">
              <label>公司名称 *</label>
              <input
                type="text"
                value={company}
                onChange={e => setCompany(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>岗位名称 *</label>
              <input
                type="text"
                value={position}
                onChange={e => setPosition(e.target.value)}
                required
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>投递日期</label>
                <input
                  type="date"
                  value={applyDate}
                  onChange={e => setApplyDate(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>状态</label>
                <select value={status} onChange={e => setStatus(e.target.value)}>
                  <option value="已投递">已投递</option>
                  <option value="面试中">面试中</option>
                  <option value="已拒绝">已拒绝</option>
                  <option value="录用">录用</option>
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>岗位链接</label>
                <input
                  type="url"
                  value={url}
                  onChange={e => setUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div className="form-group">
                <label>薪资</label>
                <input
                  type="text"
                  value={salary}
                  onChange={e => setSalary(e.target.value)}
                  placeholder="如: 200-300/天"
                />
              </div>
            </div>
            <div className="form-group">
              <label>备注</label>
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="其他备注信息"
              />
            </div>
            <div className="form-group">
              <label>面试进度</label>
              <div className="interviews-form">
                {interviews.map((interview, index) => (
                  <div key={index} className="interview-row">
                    <input
                      type="text"
                      placeholder="轮次（如: 一面）"
                      value={interview.round}
                      onChange={e => updateInterview(index, 'round', e.target.value)}
                    />
                    <input
                      type="date"
                      value={interview.date}
                      onChange={e => updateInterview(index, 'date', e.target.value)}
                    />
                    <button
                      type="button"
                      className="remove-interview-btn"
                      onClick={() => removeInterview(index)}
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button type="button" className="add-interview-btn" onClick={addInterview}>
                  + 添加面试轮次
                </button>
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-cancel" onClick={onCancel}>
              取消
            </button>
            <button type="submit" className="btn btn-submit">
              {application ? '保存' : '添加'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ApplicationCard Component
interface ApplicationCardProps {
  application: Application
  onEdit: () => void
  onDelete: () => void
}

function ApplicationCard({ application, onEdit, onDelete }: ApplicationCardProps) {
  const statusClass = {
    '已投递': 'pending',
    '面试中': 'interview',
    '已拒绝': 'rejected',
    '录用': 'offered',
  }[application.status] || 'pending'

  return (
    <div className="application-card">
      <div className="card-header">
        <div className="company-info">
          <h3>{application.company}</h3>
          <p>{application.position}</p>
        </div>
        <span className={`status-badge ${statusClass}`}>{application.status}</span>
      </div>
      <div className="card-details">
        <div className="detail-item">
          <span className="label">投递日期:</span>
          <span>{application.applyDate}</span>
        </div>
        {application.salary && (
          <div className="detail-item">
            <span className="label">薪资:</span>
            <span>{application.salary}</span>
          </div>
        )}
        {application.url && (
          <div className="detail-item">
            <span className="label">链接:</span>
            <a href={application.url} target="_blank" rel="noopener noreferrer">
              查看岗位
            </a>
          </div>
        )}
      </div>
      {application.note && (
        <div className="detail-item">
          <span className="label">备注:</span>
          <span>{application.note}</span>
        </div>
      )}
      {application.interviews.length > 0 && (
        <div className="interviews-section">
          <h4>面试进度</h4>
          {application.interviews.map((interview, index) => (
            <div key={index} className="interview-item">
              <span className="round">{interview.round}</span>
              {interview.date && <span className="date">{interview.date}</span>}
              {interview.note && <span className="note">{interview.note}</span>}
            </div>
          ))}
        </div>
      )}
      <div className="card-actions">
        <button className="action-btn" onClick={onEdit}>编辑</button>
        <button className="action-btn delete" onClick={onDelete}>删除</button>
      </div>
    </div>
  )
}

// ApplicationTracker Component
function ApplicationTracker() {
  const [applications, setApplications] = useState<Application[]>([])
  const [filter, setFilter] = useState<StatusFilter>('全部')
  const [showForm, setShowForm] = useState(false)
  const [editingApp, setEditingApp] = useState<Application | undefined>()
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    try {
      const data = await fetchApplications()
      setApplications(data)
    } catch (err) {
      console.error('Failed to load applications:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const filteredApps = filter === '全部'
    ? applications
    : applications.filter(app => app.status === filter)

  const handleAdd = () => {
    setEditingApp(undefined)
    setShowForm(true)
  }

  const handleEdit = (app: Application) => {
    setEditingApp(app)
    setShowForm(true)
  }

  const handleSubmit = async (data: Omit<Application, 'id' | 'createdAt' | 'updatedAt'>) => {
    try {
      if (editingApp) {
        await updateApplication(editingApp.id, data)
      } else {
        await createApplication(data)
      }
      await loadData()
      setShowForm(false)
      setEditingApp(undefined)
    } catch (err) {
      console.error('Failed to save application:', err)
    }
  }

  const handleDelete = async (id: string) => {
    if (confirm('确定要删除这条投递记录吗？')) {
      try {
        await deleteApplication(id)
        await loadData()
      } catch (err) {
        console.error('Failed to delete application:', err)
      }
    }
  }

  return (
    <div className="application-tracker">
      <div className="toolbar">
        <div className="filter-bar">
          {STATUS_OPTIONS.map(status => (
            <button
              key={status}
              className={`filter-btn ${filter === status ? 'active' : ''}`}
              onClick={() => setFilter(status)}
            >
              {status}
            </button>
          ))}
        </div>
        <button className="add-btn" onClick={handleAdd}>
          + 新增投递
        </button>
      </div>

      {loading ? (
        <div className="empty-state">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
          </svg>
          <p>加载中...</p>
        </div>
      ) : filteredApps.length === 0 ? (
        <div className="empty-state">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 14.115v4.981c0 .982-.795 1.778-1.777 1.778H5.527c-.982 0-1.777-.796-1.777-1.778v-4.981m0 0h13.5M5.527 8.472h13.5m-13.5 0v4.981c0 .982.795 1.778 1.777 1.778h.492" />
          </svg>
          <h3>暂无投递记录</h3>
          <p>点击"新增投递"开始记录你的实习投递情况</p>
        </div>
      ) : (
        <div className="application-list">
          {filteredApps.map(app => (
            <ApplicationCard
              key={app.id}
              application={app}
              onEdit={() => handleEdit(app)}
              onDelete={() => handleDelete(app.id)}
            />
          ))}
        </div>
      )}

      {showForm && (
        <ApplicationForm
          application={editingApp}
          onSubmit={handleSubmit}
          onCancel={() => {
            setShowForm(false)
            setEditingApp(undefined)
          }}
        />
      )}
    </div>
  )
}

// Main App Component
type Tab = 'applications' | 'resumes'

function MainApp() {
  const [activeTab, setActiveTab] = useState<Tab>('applications')

  return (
    <div className="container">
      <header>
        <h1>实习投递追踪</h1>
        <p>记录你的求职旅程</p>
      </header>

      <nav className="tab-nav">
        <button
          className={`tab-btn ${activeTab === 'applications' ? 'active' : ''}`}
          onClick={() => setActiveTab('applications')}
        >
          投递追踪
        </button>
        <button
          className={`tab-btn ${activeTab === 'resumes' ? 'active' : ''}`}
          onClick={() => setActiveTab('resumes')}
        >
          简历制作
        </button>
      </nav>

      {activeTab === 'applications' ? (
        <ApplicationTracker />
      ) : (
        <ResumeBuilder />
      )}
    </div>
  )
}

export default function App() {
  const exportPathMatch = /^\/resume-export\/([^/]+)$/.exec(window.location.pathname)
  if (exportPathMatch) {
    return <ResumeExportPage resumeId={decodeURIComponent(exportPathMatch[1])} />
  }

  return <MainApp />
}
