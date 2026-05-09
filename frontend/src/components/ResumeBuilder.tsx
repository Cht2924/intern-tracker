import type { CSSProperties, ChangeEvent, FormEvent, JSX } from 'react'
import { useEffect, useRef, useState } from 'react'

type ResumeTemplate = 'classic' | 'modern'
type LayoutDensity = 'compact' | 'standard' | 'relaxed'

interface PersonalInfo {
  name: string
  phone: string
  email: string
  status: string
  jobTarget: string
  photoUrl: string
  github: string
  blog: string
  college: string
  major: string
  degree: string
  graduationYear: string
}

interface ResumeLayout {
  density: LayoutDensity
  baseFontSize: number
  lineHeight: number
  pagePadding: number
  sectionSpacing: number
  itemSpacing: number
  headerSpacing: number
  photoSize: number
}

interface Education {
  school: string
  major: string
  degree: string
  startDate: string
  endDate: string
  description: string
}

interface Experience {
  company: string
  position: string
  startDate: string
  endDate: string
  description: string
}

interface Project {
  name: string
  role: string
  techStack: string
  startDate: string
  endDate: string
  description: string
}

interface SkillCategory {
  category: string
  items: string[]
}

interface Resume {
  id: string
  name: string
  template: ResumeTemplate
  layout: ResumeLayout
  personalInfo: PersonalInfo
  education: Education[]
  experience: Experience[]
  projects: Project[]
  skills: SkillCategory[]
  createdAt: string
  updatedAt: string
}

type ResumePayload = Omit<Resume, 'id' | 'createdAt' | 'updatedAt'>

const API_URL = '/api/resumes'
const PHOTO_UPLOAD_URL = '/api/uploads/resume-photo'

const templateOptions: Array<{ value: ResumeTemplate; label: string; description: string }> = [
  { value: 'classic', label: '经典版', description: '单栏中文简历，适合校招和正式投递。' },
  { value: 'modern', label: '现代版', description: '左右分栏，更突出视觉层次和个人信息。' },
]

const densityOptions: Array<{ value: LayoutDensity; label: string; description: string }> = [
  { value: 'compact', label: '紧凑', description: '优先保证一页 A4 容纳更多内容。' },
  { value: 'standard', label: '标准', description: '平衡可读性和页面密度。' },
  { value: 'relaxed', label: '宽松', description: '更舒展，适合内容较少的简历。' },
]

const layoutPresets: Record<LayoutDensity, ResumeLayout> = {
  compact: {
    density: 'compact',
    baseFontSize: 11,
    lineHeight: 1.32,
    pagePadding: 10,
    sectionSpacing: 10,
    itemSpacing: 6,
    headerSpacing: 10,
    photoSize: 82,
  },
  standard: {
    density: 'standard',
    baseFontSize: 12,
    lineHeight: 1.45,
    pagePadding: 14,
    sectionSpacing: 14,
    itemSpacing: 9,
    headerSpacing: 14,
    photoSize: 92,
  },
  relaxed: {
    density: 'relaxed',
    baseFontSize: 13,
    lineHeight: 1.58,
    pagePadding: 18,
    sectionSpacing: 18,
    itemSpacing: 12,
    headerSpacing: 18,
    photoSize: 102,
  },
}

const emptyPersonalInfo = (): PersonalInfo => ({
  name: '',
  phone: '',
  email: '',
  status: '',
  jobTarget: '',
  photoUrl: '',
  github: '',
  blog: '',
  college: '',
  major: '',
  degree: '',
  graduationYear: '',
})

const emptyEducation = (): Education => ({
  school: '',
  major: '',
  degree: '',
  startDate: '',
  endDate: '',
  description: '',
})

const emptyExperience = (): Experience => ({
  company: '',
  position: '',
  startDate: '',
  endDate: '',
  description: '',
})

const emptyProject = (): Project => ({
  name: '',
  role: '',
  techStack: '',
  startDate: '',
  endDate: '',
  description: '',
})

const emptySkillCategory = (): SkillCategory => ({
  category: '',
  items: [],
})

const createEmptyResumePayload = (): ResumePayload => ({
  name: '',
  template: 'classic',
  layout: { ...layoutPresets.compact },
  personalInfo: emptyPersonalInfo(),
  education: [],
  experience: [],
  projects: [],
  skills: [],
})

function isResumeTemplate(value: unknown): value is ResumeTemplate {
  return value === 'classic' || value === 'modern'
}

function isLayoutDensity(value: unknown): value is LayoutDensity {
  return value === 'compact' || value === 'standard' || value === 'relaxed'
}

function normalizeResumeTemplate(value: unknown): ResumeTemplate {
  return isResumeTemplate(value) ? value : 'classic'
}

function normalizeLayoutDensity(value: unknown): LayoutDensity {
  return isLayoutDensity(value) ? value : 'compact'
}

function normalizeString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function normalizeStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.map(item => normalizeString(item)).filter(Boolean) : []
}

function clampNumber(value: number, minValue: number, maxValue: number, fallback: number): number {
  if (Number.isNaN(value) || value === 0) {
    return fallback
  }
  if (value < minValue) {
    return minValue
  }
  if (value > maxValue) {
    return maxValue
  }
  return value
}

function normalizeLayout(raw: unknown): ResumeLayout {
  const source = typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {}
  const density = normalizeLayoutDensity(source.density)
  const preset = layoutPresets[density]

  return {
    density,
    baseFontSize: clampNumber(Number(source.baseFontSize), 10, 16, preset.baseFontSize),
    lineHeight: clampNumber(Number(source.lineHeight), 1.1, 1.9, preset.lineHeight),
    pagePadding: clampNumber(Number(source.pagePadding), 6, 24, preset.pagePadding),
    sectionSpacing: clampNumber(Number(source.sectionSpacing), 6, 24, preset.sectionSpacing),
    itemSpacing: clampNumber(Number(source.itemSpacing), 4, 18, preset.itemSpacing),
    headerSpacing: clampNumber(Number(source.headerSpacing), 6, 24, preset.headerSpacing),
    photoSize: clampNumber(Number(source.photoSize), 60, 140, preset.photoSize),
  }
}

function normalizeResume(raw: unknown): Resume {
  const source = typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {}
  const personalInfoSource =
    typeof source.personalInfo === 'object' && source.personalInfo !== null
      ? source.personalInfo as Record<string, unknown>
      : {}

  const mapCollection = <T,>(value: unknown, mapper: (item: unknown) => T): T[] =>
    Array.isArray(value) ? value.map(mapper) : []

  return {
    id: normalizeString(source.id),
    name: normalizeString(source.name),
    template: normalizeResumeTemplate(source.template),
    layout: normalizeLayout(source.layout),
    personalInfo: {
      name: normalizeString(personalInfoSource.name),
      phone: normalizeString(personalInfoSource.phone),
      email: normalizeString(personalInfoSource.email),
      status: normalizeString(personalInfoSource.status),
      jobTarget: normalizeString(personalInfoSource.jobTarget),
      photoUrl: normalizeString(personalInfoSource.photoUrl),
      github: normalizeString(personalInfoSource.github),
      blog: normalizeString(personalInfoSource.blog),
      college: normalizeString(personalInfoSource.college),
      major: normalizeString(personalInfoSource.major),
      degree: normalizeString(personalInfoSource.degree),
      graduationYear: normalizeString(personalInfoSource.graduationYear),
    },
    education: mapCollection(source.education, item => {
      const entry = typeof item === 'object' && item !== null ? item as Record<string, unknown> : {}
      return {
        school: normalizeString(entry.school),
        major: normalizeString(entry.major),
        degree: normalizeString(entry.degree),
        startDate: normalizeString(entry.startDate),
        endDate: normalizeString(entry.endDate),
        description: normalizeString(entry.description),
      }
    }),
    experience: mapCollection(source.experience, item => {
      const entry = typeof item === 'object' && item !== null ? item as Record<string, unknown> : {}
      return {
        company: normalizeString(entry.company),
        position: normalizeString(entry.position),
        startDate: normalizeString(entry.startDate),
        endDate: normalizeString(entry.endDate),
        description: normalizeString(entry.description),
      }
    }),
    projects: mapCollection(source.projects, item => {
      const entry = typeof item === 'object' && item !== null ? item as Record<string, unknown> : {}
      return {
        name: normalizeString(entry.name),
        role: normalizeString(entry.role),
        techStack: normalizeString(entry.techStack),
        startDate: normalizeString(entry.startDate),
        endDate: normalizeString(entry.endDate),
        description: normalizeString(entry.description),
      }
    }),
    skills: mapCollection(source.skills, item => {
      const entry = typeof item === 'object' && item !== null ? item as Record<string, unknown> : {}
      return {
        category: normalizeString(entry.category),
        items: normalizeStringList(entry.items),
      }
    }),
    createdAt: normalizeString(source.createdAt),
    updatedAt: normalizeString(source.updatedAt),
  }
}

function templateLabel(template: ResumeTemplate): string {
  return template === 'modern' ? '现代版' : '经典版'
}

function densityLabel(density: LayoutDensity): string {
  return densityOptions.find(option => option.value === density)?.label ?? '紧凑'
}

function ensureOk(response: Response): Response {
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`)
  }
  return response
}

async function fetchResumes(): Promise<Resume[]> {
  const response = ensureOk(await fetch(API_URL))
  const data: unknown = await response.json()
  return Array.isArray(data) ? data.map(normalizeResume) : []
}

async function fetchResume(id: string): Promise<Resume> {
  const response = ensureOk(await fetch(`${API_URL}/${id}`))
  return normalizeResume(await response.json())
}

async function createResume(resume: ResumePayload): Promise<Resume> {
  const response = ensureOk(await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(resume),
  }))
  return normalizeResume(await response.json())
}

async function updateResume(id: string, resume: ResumePayload): Promise<Resume> {
  const response = ensureOk(await fetch(`${API_URL}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(resume),
  }))
  return normalizeResume(await response.json())
}

async function deleteResume(id: string): Promise<void> {
  ensureOk(await fetch(`${API_URL}/${id}`, { method: 'DELETE' }))
}

async function uploadResumePhoto(file: File): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)

  const response = ensureOk(await fetch(PHOTO_UPLOAD_URL, {
    method: 'POST',
    body: formData,
  }))
  const data = await response.json() as { url?: string }
  if (!data.url) {
    throw new Error('missing uploaded photo url')
  }
  return data.url
}

async function downloadResumePdf(id: string, fallbackName: string): Promise<void> {
  const response = ensureOk(await fetch(`${API_URL}/${id}/pdf`))
  const pdfBlob = await response.blob()
  const objectUrl = URL.createObjectURL(pdfBlob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = `${fallbackName || 'resume'}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(objectUrl)
}

function formatResumeDate(value: string): string {
  const matched = /^(\d{4})-(\d{2})$/.exec(value)
  if (!matched) {
    return value
  }

  return `${matched[1]}年${matched[2]}月`
}

function formatDateRange(startDate: string, endDate: string): string {
  const formattedStart = formatResumeDate(startDate)
  const formattedEnd = formatResumeDate(endDate)

  if (formattedStart && formattedEnd) {
    return `${formattedStart} - ${formattedEnd}`
  }
  return formattedStart || formattedEnd || '时间待补充'
}

function renderRichText(content: string): JSX.Element[] {
  const lines = content
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)

  const elements: JSX.Element[] = []
  let bulletBuffer: string[] = []

  const flushBullets = () => {
    if (bulletBuffer.length === 0) {
      return
    }

    elements.push(
      <ul key={`bullets-${elements.length}`} className="entry-bullets">
        {bulletBuffer.map((item, index) => (
          <li key={`${item}-${index}`}>{item}</li>
        ))}
      </ul>,
    )
    bulletBuffer = []
  }

  lines.forEach((line, index) => {
    const normalized = line.replace(/^[•·-]\s*/, '')
    const isBullet = /^[•·-]/.test(line)

    if (isBullet) {
      bulletBuffer.push(normalized)
      return
    }

    flushBullets()
    elements.push(<p key={`${line}-${index}`}>{line}</p>)
  })

  flushBullets()

  return elements
}

function buildLayoutStyle(layout: ResumeLayout): CSSProperties {
  return {
    '--resume-font-size': `${layout.baseFontSize}px`,
    '--resume-line-height': `${layout.lineHeight}`,
    '--resume-page-padding': `${layout.pagePadding}mm`,
    '--resume-section-gap': `${layout.sectionSpacing}px`,
    '--resume-item-gap': `${layout.itemSpacing}px`,
    '--resume-header-gap': `${layout.headerSpacing}px`,
    '--resume-photo-size': `${layout.photoSize}px`,
    '--resume-title-size': `${layout.baseFontSize + 13}px`,
    '--resume-heading-size': `${layout.baseFontSize + 3}px`,
    '--resume-subtitle-size': `${layout.baseFontSize}px`,
    '--resume-meta-size': `${Math.max(layout.baseFontSize - 1, 9)}px`,
    '--resume-photo-shell-width': `${Math.max(layout.photoSize + 24, 110)}px`,
  } as CSSProperties
}

function sanitizePhotoUrl(url: string): string {
  return url.startsWith('/uploads/') ? url : ''
}

interface TemplateSelectProps {
  value: ResumeTemplate
  onChange: (value: ResumeTemplate) => void
}

function TemplateSelect({ value, onChange }: TemplateSelectProps) {
  return (
    <div className="template-select-grid">
      {templateOptions.map(option => (
        <button
          key={option.value}
          type="button"
          className={`template-option ${value === option.value ? 'active' : ''}`}
          onClick={() => onChange(option.value)}
        >
          <span className="template-option-title">{option.label}</span>
          <span className="template-option-description">{option.description}</span>
        </button>
      ))}
    </div>
  )
}

interface LayoutControlProps {
  layout: ResumeLayout
  onDensityChange: (density: LayoutDensity) => void
  onNumberChange: (field: keyof ResumeLayout, value: number) => void
}

function LayoutControls({ layout, onDensityChange, onNumberChange }: LayoutControlProps) {
  const sliders: Array<{
    field: keyof ResumeLayout
    label: string
    min: number
    max: number
    step: number
    unit: string
  }> = [
    { field: 'baseFontSize', label: '正文字号', min: 10, max: 16, step: 1, unit: 'px' },
    { field: 'lineHeight', label: '行间距', min: 1.1, max: 1.9, step: 0.05, unit: '' },
    { field: 'pagePadding', label: '页边距', min: 6, max: 24, step: 1, unit: 'mm' },
    { field: 'sectionSpacing', label: '分节间距', min: 6, max: 24, step: 1, unit: 'px' },
    { field: 'itemSpacing', label: '条目间距', min: 4, max: 18, step: 1, unit: 'px' },
    { field: 'headerSpacing', label: '头部间距', min: 6, max: 24, step: 1, unit: 'px' },
    { field: 'photoSize', label: '头像大小', min: 60, max: 140, step: 1, unit: 'px' },
  ]

  return (
    <div className="layout-panel">
      <div className="layout-density-row">
        {densityOptions.map(option => (
          <button
            key={option.value}
            type="button"
            className={`density-option ${layout.density === option.value ? 'active' : ''}`}
            onClick={() => onDensityChange(option.value)}
          >
            <span>{option.label}</span>
            <small>{option.description}</small>
          </button>
        ))}
      </div>
      <div className="layout-slider-grid">
        {sliders.map(slider => (
          <label key={slider.field} className="layout-slider-card">
            <div className="layout-slider-header">
              <span>{slider.label}</span>
              <strong>
                {layout[slider.field]}
                {slider.unit}
              </strong>
            </div>
            <input
              type="range"
              min={slider.min}
              max={slider.max}
              step={slider.step}
              value={Number(layout[slider.field])}
              onChange={event => onNumberChange(slider.field, Number(event.target.value))}
            />
          </label>
        ))}
      </div>
    </div>
  )
}

interface ResumeFormProps {
  resume?: Resume
  onSubmit: (data: ResumePayload) => void
  onCancel: () => void
}

function ResumeForm({ resume, onSubmit, onCancel }: ResumeFormProps) {
  const initial = resume ?? { id: '', createdAt: '', updatedAt: '', ...createEmptyResumePayload() }

  const [name, setName] = useState(initial.name)
  const [template, setTemplate] = useState<ResumeTemplate>(initial.template)
  const [layout, setLayout] = useState<ResumeLayout>(initial.layout)
  const [personalInfo, setPersonalInfo] = useState<PersonalInfo>(initial.personalInfo)
  const [education, setEducation] = useState<Education[]>(initial.education)
  const [experience, setExperience] = useState<Experience[]>(initial.experience)
  const [projects, setProjects] = useState<Project[]>(initial.projects)
  const [skills, setSkills] = useState<SkillCategory[]>(initial.skills)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [uploadError, setUploadError] = useState('')

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSubmit({
      name,
      template,
      layout,
      personalInfo,
      education,
      experience,
      projects,
      skills,
    })
  }

  const updatePersonalInfo = (field: keyof PersonalInfo, value: string) => {
    setPersonalInfo(current => ({ ...current, [field]: value }))
  }

  const updateLayout = (field: keyof ResumeLayout, value: number) => {
    setLayout(current => ({
      ...current,
      [field]: field === 'lineHeight' ? Number(value.toFixed(2)) : Math.round(value),
    }))
  }

  const applyDensityPreset = (density: LayoutDensity) => {
    setLayout({ ...layoutPresets[density] })
  }

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) {
      return
    }

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setUploadError('仅支持 JPG 或 PNG 图片。')
      event.target.value = ''
      return
    }

    setUploadError('')
    setUploadingPhoto(true)

    try {
      const photoUrl = await uploadResumePhoto(file)
      updatePersonalInfo('photoUrl', photoUrl)
    } catch (error) {
      console.error('Failed to upload photo:', error)
      setUploadError('证件照上传失败，请重试。')
    } finally {
      setUploadingPhoto(false)
      event.target.value = ''
    }
  }

  const updateEducation = (index: number, field: keyof Education, value: string) => {
    setEducation(current => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, [field]: value } : item
    )))
  }

  const updateExperience = (index: number, field: keyof Experience, value: string) => {
    setExperience(current => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, [field]: value } : item
    )))
  }

  const updateProject = (index: number, field: keyof Project, value: string) => {
    setProjects(current => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, [field]: value } : item
    )))
  }

  const updateSkillCategory = (index: number, category: string) => {
    setSkills(current => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, category } : item
    )))
  }

  const updateSkillItems = (index: number, itemsStr: string) => {
    const items = itemsStr
      .split(',')
      .map(item => item.trim())
      .filter(Boolean)

    setSkills(current => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, items } : item
    )))
  }

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal modal-large" onClick={event => event.stopPropagation()}>
        <div className="modal-header">
          <h2>{resume ? '编辑简历' : '新建简历'}</h2>
          <button className="modal-close" onClick={onCancel}>&times;</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-section">
              <h3>基本信息</h3>
              <div className="form-group">
                <label>简历名称 *</label>
                <input
                  type="text"
                  value={name}
                  onChange={event => setName(event.target.value)}
                  placeholder="例如：后端开发-春招通用版"
                  required
                />
              </div>
              <div className="form-group">
                <label>模板选择</label>
                <TemplateSelect value={template} onChange={setTemplate} />
              </div>
              <div className="form-group">
                <label>证件照</label>
                <div className="photo-upload-panel">
                  <div className="photo-upload-preview">
                    {sanitizePhotoUrl(personalInfo.photoUrl) ? (
                      <img src={sanitizePhotoUrl(personalInfo.photoUrl)} alt="证件照预览" />
                    ) : (
                      <div className="photo-upload-placeholder">上传证件照</div>
                    )}
                  </div>
                  <div className="photo-upload-actions">
                    <label className="photo-upload-button">
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        onChange={handlePhotoChange}
                        disabled={uploadingPhoto}
                      />
                      {uploadingPhoto ? '上传中...' : '选择图片'}
                    </label>
                    {sanitizePhotoUrl(personalInfo.photoUrl) && (
                      <button
                        type="button"
                        className="photo-remove-button"
                        onClick={() => updatePersonalInfo('photoUrl', '')}
                      >
                        移除照片
                      </button>
                    )}
                    <p>建议上传白底或蓝底竖版证件照，支持 JPG / PNG。</p>
                    {uploadError && <span className="form-error-text">{uploadError}</span>}
                  </div>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>姓名</label>
                  <input
                    type="text"
                    value={personalInfo.name}
                    onChange={event => updatePersonalInfo('name', event.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>电话</label>
                  <input
                    type="tel"
                    value={personalInfo.phone}
                    onChange={event => updatePersonalInfo('phone', event.target.value)}
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>当前状态</label>
                  <input
                    type="text"
                    value={personalInfo.status}
                    onChange={event => updatePersonalInfo('status', event.target.value)}
                    placeholder="例如：随时到岗"
                  />
                </div>
                <div className="form-group">
                  <label>求职意向</label>
                  <input
                    type="text"
                    value={personalInfo.jobTarget}
                    onChange={event => updatePersonalInfo('jobTarget', event.target.value)}
                    placeholder="例如：AI应用开发 / 后端开发"
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>邮箱</label>
                  <input
                    type="email"
                    value={personalInfo.email}
                    onChange={event => updatePersonalInfo('email', event.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>GitHub</label>
                  <input
                    type="text"
                    value={personalInfo.github}
                    onChange={event => updatePersonalInfo('github', event.target.value)}
                    placeholder="github.com/username"
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>博客</label>
                  <input
                    type="text"
                    value={personalInfo.blog}
                    onChange={event => updatePersonalInfo('blog', event.target.value)}
                    placeholder="https://your-blog.example"
                  />
                </div>
                <div className="form-group">
                  <label>学历</label>
                  <select
                    value={personalInfo.degree}
                    onChange={event => updatePersonalInfo('degree', event.target.value)}
                  >
                    <option value="">请选择</option>
                    <option value="本科">本科</option>
                    <option value="硕士">硕士</option>
                    <option value="博士">博士</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>学校</label>
                  <input
                    type="text"
                    value={personalInfo.college}
                    onChange={event => updatePersonalInfo('college', event.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>专业</label>
                  <input
                    type="text"
                    value={personalInfo.major}
                    onChange={event => updatePersonalInfo('major', event.target.value)}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>毕业年份</label>
                <input
                  type="text"
                  value={personalInfo.graduationYear}
                  onChange={event => updatePersonalInfo('graduationYear', event.target.value)}
                  placeholder="例如：2027"
                />
              </div>
            </div>

            <div className="form-section">
              <h3>排版设置</h3>
              <LayoutControls
                layout={layout}
                onDensityChange={applyDensityPreset}
                onNumberChange={updateLayout}
              />
            </div>

            <div className="form-section">
              <h3>教育经历</h3>
              {education.map((item, index) => (
                <div key={`education-${index}`} className="entry-card">
                  <div className="form-row">
                    <div className="form-group">
                      <label>学校</label>
                      <input
                        type="text"
                        value={item.school}
                        onChange={event => updateEducation(index, 'school', event.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label>专业</label>
                      <input
                        type="text"
                        value={item.major}
                        onChange={event => updateEducation(index, 'major', event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label>学历</label>
                      <select
                        value={item.degree}
                        onChange={event => updateEducation(index, 'degree', event.target.value)}
                      >
                        <option value="">请选择</option>
                        <option value="本科">本科</option>
                        <option value="硕士">硕士</option>
                        <option value="博士">博士</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>时间</label>
                      <div className="date-range">
                        <input
                          type="month"
                          value={item.startDate}
                          onChange={event => updateEducation(index, 'startDate', event.target.value)}
                        />
                        <span>至</span>
                        <input
                          type="month"
                          value={item.endDate}
                          onChange={event => updateEducation(index, 'endDate', event.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="form-group">
                    <label>描述</label>
                    <textarea
                      value={item.description}
                      onChange={event => updateEducation(index, 'description', event.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="remove-btn"
                    onClick={() => setEducation(current => current.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    删除此条
                  </button>
                </div>
              ))}
              <button type="button" className="add-btn-secondary" onClick={() => setEducation(current => [...current, emptyEducation()])}>
                + 添加教育经历
              </button>
            </div>

            <div className="form-section">
              <h3>实习 / 工作经历</h3>
              {experience.map((item, index) => (
                <div key={`experience-${index}`} className="entry-card">
                  <div className="form-row">
                    <div className="form-group">
                      <label>公司</label>
                      <input
                        type="text"
                        value={item.company}
                        onChange={event => updateExperience(index, 'company', event.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label>岗位</label>
                      <input
                        type="text"
                        value={item.position}
                        onChange={event => updateExperience(index, 'position', event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="form-group">
                    <label>时间</label>
                    <div className="date-range">
                      <input
                        type="month"
                        value={item.startDate}
                        onChange={event => updateExperience(index, 'startDate', event.target.value)}
                      />
                      <span>至</span>
                      <input
                        type="month"
                        value={item.endDate}
                        onChange={event => updateExperience(index, 'endDate', event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="form-group">
                    <label>工作内容</label>
                    <textarea
                      value={item.description}
                      onChange={event => updateExperience(index, 'description', event.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="remove-btn"
                    onClick={() => setExperience(current => current.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    删除此条
                  </button>
                </div>
              ))}
              <button type="button" className="add-btn-secondary" onClick={() => setExperience(current => [...current, emptyExperience()])}>
                + 添加经历
              </button>
            </div>

            <div className="form-section">
              <h3>项目经历</h3>
              {projects.map((item, index) => (
                <div key={`project-${index}`} className="entry-card">
                  <div className="form-row">
                    <div className="form-group">
                      <label>项目名称</label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={event => updateProject(index, 'name', event.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label>角色</label>
                      <input
                        type="text"
                        value={item.role}
                        onChange={event => updateProject(index, 'role', event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="form-group">
                    <label>技术栈</label>
                    <input
                      type="text"
                      value={item.techStack}
                      onChange={event => updateProject(index, 'techStack', event.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label>时间</label>
                    <div className="date-range">
                      <input
                        type="month"
                        value={item.startDate}
                        onChange={event => updateProject(index, 'startDate', event.target.value)}
                      />
                      <span>至</span>
                      <input
                        type="month"
                        value={item.endDate}
                        onChange={event => updateProject(index, 'endDate', event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="form-group">
                    <label>项目描述</label>
                    <textarea
                      value={item.description}
                      onChange={event => updateProject(index, 'description', event.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="remove-btn"
                    onClick={() => setProjects(current => current.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    删除此条
                  </button>
                </div>
              ))}
              <button type="button" className="add-btn-secondary" onClick={() => setProjects(current => [...current, emptyProject()])}>
                + 添加项目
              </button>
            </div>

            <div className="form-section">
              <h3>技能</h3>
              {skills.map((item, index) => (
                <div key={`skill-${index}`} className="entry-card">
                  <div className="form-row">
                    <div className="form-group">
                      <label>类别</label>
                      <input
                        type="text"
                        value={item.category}
                        onChange={event => updateSkillCategory(index, event.target.value)}
                        placeholder="例如：专业技能"
                      />
                    </div>
                    <div className="form-group">
                      <label>技能列表</label>
                      <input
                        type="text"
                        value={item.items.join(', ')}
                        onChange={event => updateSkillItems(index, event.target.value)}
                        placeholder="使用英文逗号分隔，例如：Go, Redis, Kafka"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    className="remove-btn"
                    onClick={() => setSkills(current => current.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    删除此条
                  </button>
                </div>
              ))}
              <button type="button" className="add-btn-secondary" onClick={() => setSkills(current => [...current, emptySkillCategory()])}>
                + 添加技能类别
              </button>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-cancel" onClick={onCancel}>
              取消
            </button>
            <button type="submit" className="btn btn-submit">
              {resume ? '保存' : '创建'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

interface TemplateProps {
  resume: Resume
}

function ResumeMeta({ resume }: TemplateProps) {
  const info = resume.personalInfo
  const contactItems = [
    info.phone,
    info.email,
    info.github ? `GitHub: ${info.github}` : '',
    info.blog ? `博客: ${info.blog}` : '',
  ].filter(Boolean)

  const educationSummary = [
    info.college,
    info.major,
    info.degree,
    info.graduationYear ? `${info.graduationYear} 届` : '',
  ].filter(Boolean).join(' · ')

  const profileSummary = [
    info.status ? `当前状态：${info.status}` : '',
    info.jobTarget ? `求职意向：${info.jobTarget}` : '',
  ].filter(Boolean).join(' | ')

  return (
    <>
      <div className="resume-contact-list">
        {contactItems.map(item => <span key={item}>{item}</span>)}
      </div>
      {profileSummary && <div className="resume-profile-line">{profileSummary}</div>}
      {educationSummary && <div className="resume-summary-line">{educationSummary}</div>}
    </>
  )
}

function ClassicResumeTemplate({ resume }: TemplateProps) {
  const photoUrl = sanitizePhotoUrl(resume.personalInfo.photoUrl)

  return (
    <div className="resume-preview resume-preview-classic" style={buildLayoutStyle(resume.layout)}>
      <div className="resume-header resume-header-classic">
        <div className="resume-header-grid">
          <div className="resume-header-spacer" />
          <div className="resume-header-content">
            <h1>{resume.personalInfo.name || resume.name || '未命名简历'}</h1>
            <ResumeMeta resume={resume} />
          </div>
          <div className="resume-photo-shell">
            {photoUrl ? (
              <img className="resume-photo" src={photoUrl} alt="证件照" />
            ) : (
              <div className="resume-photo-placeholder">证件照</div>
            )}
          </div>
        </div>
      </div>

      {resume.education.length > 0 && (
        <section className="resume-section">
          <h2>教育经历</h2>
          {resume.education.map((item, index) => (
            <div key={`classic-education-${index}`} className="resume-entry">
              <div className="entry-header">
                <span className="entry-title">{item.school || '学校待补充'}</span>
                <span className="entry-date">{formatDateRange(item.startDate, item.endDate)}</span>
              </div>
              <div className="entry-subtitle">{[item.major, item.degree].filter(Boolean).join(' · ')}</div>
              {item.description && <div className="entry-content">{renderRichText(item.description)}</div>}
            </div>
          ))}
        </section>
      )}

      {resume.experience.length > 0 && (
        <section className="resume-section">
          <h2>实习 / 工作经历</h2>
          {resume.experience.map((item, index) => (
            <div key={`classic-experience-${index}`} className="resume-entry">
              <div className="entry-header">
                <span className="entry-title">{item.company || '公司待补充'}</span>
                <span className="entry-date">{formatDateRange(item.startDate, item.endDate)}</span>
              </div>
              {item.position && <div className="entry-subtitle">{item.position}</div>}
              {item.description && <div className="entry-content">{renderRichText(item.description)}</div>}
            </div>
          ))}
        </section>
      )}

      {resume.projects.length > 0 && (
        <section className="resume-section">
          <h2>项目经历</h2>
          {resume.projects.map((item, index) => (
            <div key={`classic-project-${index}`} className="resume-entry">
              <div className="entry-header">
                <span className="entry-title">{item.name || '项目待补充'}</span>
                <span className="entry-date">{formatDateRange(item.startDate, item.endDate)}</span>
              </div>
              <div className="entry-subtitle">{[item.role, item.techStack].filter(Boolean).join(' · ')}</div>
              {item.description && <div className="entry-content">{renderRichText(item.description)}</div>}
            </div>
          ))}
        </section>
      )}

      {resume.skills.length > 0 && (
        <section className="resume-section">
          <h2>技能</h2>
          <div className="skills-list">
            {resume.skills.map((item, index) => (
              <div key={`classic-skill-${index}`} className="skill-category">
                {item.category && <strong>{item.category}：</strong>}
                <ul className="skill-bullet-list">
                  {item.items.map((skill, skillIndex) => (
                    <li key={`${skill}-${skillIndex}`}>{skill}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function ModernResumeTemplate({ resume }: TemplateProps) {
  const info = resume.personalInfo
  const photoUrl = sanitizePhotoUrl(info.photoUrl)

  return (
    <div className="resume-preview resume-preview-modern" style={buildLayoutStyle(resume.layout)}>
      <div className="resume-modern-shell">
        <aside className="resume-modern-sidebar">
          <div className="resume-modern-hero">
            <div className="resume-template-chip">现代版</div>
            {photoUrl && <img className="resume-photo resume-photo-modern" src={photoUrl} alt="证件照" />}
            <h1>{info.name || resume.name || '未命名简历'}</h1>
            <p>{resume.name}</p>
          </div>

          <section className="resume-modern-block">
            <h2>联系</h2>
            <div className="modern-contact-list">
              {info.phone && <span>{info.phone}</span>}
              {info.email && <span>{info.email}</span>}
              {info.status && <span>{info.status}</span>}
              {info.jobTarget && <span>{info.jobTarget}</span>}
              {info.github && <span>{info.github}</span>}
              {info.blog && <span>{info.blog}</span>}
            </div>
          </section>

          {(info.college || info.major || info.degree || info.graduationYear) && (
            <section className="resume-modern-block">
              <h2>概览</h2>
              <div className="modern-summary-list">
                {info.college && <span>{info.college}</span>}
                {info.major && <span>{info.major}</span>}
                {info.degree && <span>{info.degree}</span>}
                {info.graduationYear && <span>{info.graduationYear} 届</span>}
              </div>
            </section>
          )}

          {resume.skills.length > 0 && (
            <section className="resume-modern-block">
              <h2>技能</h2>
              <div className="modern-skill-stack">
                {resume.skills.map((item, index) => (
                  <div key={`modern-skill-${index}`} className="modern-skill-group">
                    <strong>{item.category || '技能'}</strong>
                    <ul className="modern-skill-list">
                      {item.items.map((skill, skillIndex) => (
                        <li key={`${skill}-${skillIndex}`}>{skill}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>

        <main className="resume-modern-main">
          {resume.education.length > 0 && (
            <section className="resume-section modern-section">
              <h2>教育经历</h2>
              {resume.education.map((item, index) => (
                <div key={`modern-education-${index}`} className="resume-entry modern-entry">
                  <div className="entry-header">
                    <span className="entry-title">{item.school || '学校待补充'}</span>
                    <span className="entry-date">{formatDateRange(item.startDate, item.endDate)}</span>
                  </div>
                  <div className="entry-subtitle">{[item.major, item.degree].filter(Boolean).join(' · ')}</div>
                  {item.description && <div className="entry-content">{renderRichText(item.description)}</div>}
                </div>
              ))}
            </section>
          )}

          {resume.experience.length > 0 && (
            <section className="resume-section modern-section">
              <h2>实习 / 工作经历</h2>
              {resume.experience.map((item, index) => (
                <div key={`modern-experience-${index}`} className="resume-entry modern-entry">
                  <div className="entry-header">
                    <span className="entry-title">{item.company || '公司待补充'}</span>
                    <span className="entry-date">{formatDateRange(item.startDate, item.endDate)}</span>
                  </div>
                  {item.position && <div className="entry-subtitle">{item.position}</div>}
                  {item.description && <div className="entry-content">{renderRichText(item.description)}</div>}
                </div>
              ))}
            </section>
          )}

          {resume.projects.length > 0 && (
            <section className="resume-section modern-section">
              <h2>项目经历</h2>
              {resume.projects.map((item, index) => (
                <div key={`modern-project-${index}`} className="resume-entry modern-entry">
                  <div className="entry-header">
                    <span className="entry-title">{item.name || '项目待补充'}</span>
                    <span className="entry-date">{formatDateRange(item.startDate, item.endDate)}</span>
                  </div>
                  <div className="entry-subtitle">{[item.role, item.techStack].filter(Boolean).join(' · ')}</div>
                  {item.description && <div className="entry-content">{renderRichText(item.description)}</div>}
                </div>
              ))}
            </section>
          )}
        </main>
      </div>
    </div>
  )
}

function ResumeDocument({ resume }: TemplateProps) {
  return resume.template === 'modern'
    ? <ModernResumeTemplate resume={resume} />
    : <ClassicResumeTemplate resume={resume} />
}

interface ResumePreviewProps {
  resume: Resume
  onClose: () => void
}

function ResumePreview({ resume, onClose }: ResumePreviewProps) {
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    document.body.classList.add('printing-resume-preview')

    return () => {
      document.body.classList.remove('printing-resume-preview')
    }
  }, [])

  const handleExport = async () => {
    if (exporting) {
      return
    }

    try {
      setExporting(true)
      await downloadResumePdf(resume.id, resume.name || resume.personalInfo.name || 'resume')
    } catch (error) {
      console.error('Failed to export resume PDF:', error)
      window.alert('PDF 导出失败，请稍后重试。')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-preview" onClick={event => event.stopPropagation()}>
        <div className="modal-header no-print">
          <div className="preview-title-group">
            <h2>简历预览</h2>
            <span className="resume-card-template">{templateLabel(resume.template)}</span>
            <span className="resume-density-badge">{densityLabel(resume.layout.density)}</span>
          </div>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="modal-body-preview">
          <ResumeDocument resume={resume} />
        </div>
        <div className="modal-footer no-print">
          <button type="button" className="btn btn-cancel" onClick={onClose}>
            关闭
          </button>
          <button type="button" className="btn btn-submit" onClick={handleExport} disabled={exporting}>
            {exporting ? '导出中...' : '导出 PDF'}
          </button>
        </div>
      </div>
    </div>
  )
}

interface ResumeExportPageProps {
  resumeId: string
}

export function ResumeExportPage({ resumeId }: ResumeExportPageProps) {
  const [resume, setResume] = useState<Resume | undefined>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exportScale, setExportScale] = useState(1)
  const exportSheetRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    document.body.classList.add('resume-export-active')
    void fetchResume(resumeId)
      .then(data => {
        setResume(data)
        document.title = `${data.name || data.personalInfo.name || 'resume'} - PDF`
      })
      .catch(fetchError => {
        console.error('Failed to load resume export page:', fetchError)
        setError('简历加载失败')
      })
      .finally(() => {
        setLoading(false)
      })

    return () => {
      document.body.classList.remove('resume-export-active')
    }
  }, [resumeId])

  useEffect(() => {
    if (!resume) {
      return
    }

    let cancelled = false
    const cleanupCallbacks: Array<() => void> = []

    const recalculateScale = () => {
      if (cancelled || !exportSheetRef.current) {
        return
      }

      const preview = exportSheetRef.current.querySelector('.resume-preview') as HTMLElement | null
      if (!preview) {
        return
      }

      const availableHeight = exportSheetRef.current.clientHeight
      const contentHeight = preview.scrollHeight
      if (availableHeight === 0 || contentHeight === 0) {
        return
      }

      const nextScale = Math.min(1, availableHeight / contentHeight)
      setExportScale(nextScale < 0.999 ? Number(nextScale.toFixed(3)) : 1)
    }

    const scheduleRecalculate = () => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(recalculateScale)
      })
    }

    const timerIds = [0, 200, 800, 1500].map(delay => window.setTimeout(scheduleRecalculate, delay))
    cleanupCallbacks.push(() => {
      timerIds.forEach(timerId => window.clearTimeout(timerId))
    })

    const images = Array.from(document.images)
    images.forEach(image => {
      if (!image.complete) {
        image.addEventListener('load', scheduleRecalculate)
        image.addEventListener('error', scheduleRecalculate)
        cleanupCallbacks.push(() => {
          image.removeEventListener('load', scheduleRecalculate)
          image.removeEventListener('error', scheduleRecalculate)
        })
      }
    })

    const fontSet = document.fonts
    if (fontSet) {
      void fontSet.ready.then(scheduleRecalculate)
    }

    window.addEventListener('resize', scheduleRecalculate)
    cleanupCallbacks.push(() => {
      window.removeEventListener('resize', scheduleRecalculate)
    })

    scheduleRecalculate()

    return () => {
      cancelled = true
      cleanupCallbacks.forEach(callback => callback())
    }
  }, [resume])

  if (loading) {
    return <div className="resume-export-page"><p className="resume-export-state">正在生成简历页面...</p></div>
  }

  if (!resume || error) {
    return <div className="resume-export-page"><p className="resume-export-state">{error || '简历不存在'}</p></div>
  }

  return (
    <div className="resume-export-page">
      <div ref={exportSheetRef} className="resume-export-sheet">
        <div className="resume-export-scale" style={{ transform: `scale(${exportScale})` }}>
          <ResumeDocument resume={resume} />
        </div>
      </div>
    </div>
  )
}

export default function ResumeBuilder() {
  const [resumes, setResumes] = useState<Resume[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editingResume, setEditingResume] = useState<Resume | undefined>()
  const [previewResume, setPreviewResume] = useState<Resume | undefined>()
  const [loading, setLoading] = useState(true)
  const [exportingResumeId, setExportingResumeId] = useState('')

  const loadData = async () => {
    try {
      const data = await fetchResumes()
      setResumes(data)
    } catch (error) {
      console.error('Failed to load resumes:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const handleSubmit = async (data: ResumePayload) => {
    try {
      if (editingResume) {
        await updateResume(editingResume.id, data)
      } else {
        await createResume(data)
      }

      await loadData()
      setShowForm(false)
      setEditingResume(undefined)
    } catch (error) {
      console.error('Failed to save resume:', error)
    }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('确定要删除这份简历吗？')) {
      return
    }

    try {
      await deleteResume(id)
      await loadData()
      if (previewResume?.id === id) {
        setPreviewResume(undefined)
      }
    } catch (error) {
      console.error('Failed to delete resume:', error)
    }
  }

  const handleTemplateChange = async (resume: Resume, template: ResumeTemplate) => {
    if (resume.template === template) {
      return
    }

    try {
      await updateResume(resume.id, {
        name: resume.name,
        template,
        layout: resume.layout,
        personalInfo: resume.personalInfo,
        education: resume.education,
        experience: resume.experience,
        projects: resume.projects,
        skills: resume.skills,
      })
      await loadData()
      if (previewResume?.id === resume.id) {
        setPreviewResume({ ...previewResume, template })
      }
    } catch (error) {
      console.error('Failed to switch template:', error)
    }
  }

  const handleExport = async (resume: Resume) => {
    if (exportingResumeId) {
      return
    }

    try {
      setExportingResumeId(resume.id)
      await downloadResumePdf(resume.id, resume.name || resume.personalInfo.name || 'resume')
    } catch (error) {
      console.error('Failed to export resume PDF:', error)
      window.alert('PDF 导出失败，请稍后重试。')
    } finally {
      setExportingResumeId('')
    }
  }

  return (
    <div className="resume-builder">
      <div className="toolbar">
        <h2>我的简历</h2>
        <button
          className="add-btn"
          onClick={() => {
            setEditingResume(undefined)
            setShowForm(true)
          }}
        >
          + 新建简历
        </button>
      </div>

      {loading ? (
        <div className="empty-state">
          <p>加载中...</p>
        </div>
      ) : resumes.length === 0 ? (
        <div className="empty-state">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
          </svg>
          <h3>还没有简历</h3>
          <p>先填写一份基础内容，再用排版面板微调到合适的一页效果。</p>
        </div>
      ) : (
        <div className="resume-list">
          {resumes.map(resume => (
            <div key={resume.id} className="resume-card">
              <div className="resume-card-header">
                <div className="resume-card-title-block">
                  <h3>{resume.name || '未命名简历'}</h3>
                  <span className="resume-date">
                    更新于 {resume.updatedAt ? new Date(resume.updatedAt).toLocaleDateString('zh-CN') : '未知'}
                  </span>
                </div>
                <div className="resume-card-badges">
                  <span className="resume-card-template">{templateLabel(resume.template)}</span>
                  <span className="resume-density-badge">{densityLabel(resume.layout.density)}</span>
                </div>
              </div>
              <div className="resume-card-info resume-card-info-grid">
                {sanitizePhotoUrl(resume.personalInfo.photoUrl) && (
                  <img
                    className="resume-card-photo"
                    src={sanitizePhotoUrl(resume.personalInfo.photoUrl)}
                    alt="证件照缩略图"
                  />
                )}
                <div>
                  {resume.personalInfo.name && <p>姓名：{resume.personalInfo.name}</p>}
                  {resume.personalInfo.college && <p>学校：{resume.personalInfo.college}</p>}
                  <p>经历：{resume.experience.length} 条</p>
                  <p>项目：{resume.projects.length} 条</p>
                </div>
              </div>
              <div className="resume-template-switcher">
                <span>模板</span>
                <select
                  value={resume.template}
                  onChange={event => handleTemplateChange(resume, normalizeResumeTemplate(event.target.value))}
                >
                  {templateOptions.map(option => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="resume-card-actions">
                <button className="action-btn" onClick={() => setPreviewResume(resume)}>预览</button>
                <button className="action-btn" onClick={() => void handleExport(resume)} disabled={exportingResumeId === resume.id}>
                  {exportingResumeId === resume.id ? '导出中...' : '导出 PDF'}
                </button>
                <button
                  className="action-btn"
                  onClick={() => {
                    setEditingResume(resume)
                    setShowForm(true)
                  }}
                >
                  编辑
                </button>
                <button className="action-btn delete" onClick={() => handleDelete(resume.id)}>删除</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <ResumeForm
          resume={editingResume}
          onSubmit={handleSubmit}
          onCancel={() => {
            setShowForm(false)
            setEditingResume(undefined)
          }}
        />
      )}

      {previewResume && (
        <ResumePreview
          resume={previewResume}
          onClose={() => setPreviewResume(undefined)}
        />
      )}
    </div>
  )
}
