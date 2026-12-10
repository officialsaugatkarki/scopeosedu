'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, BookOpen, Download, Edit3, Plus, Printer, Search, Trash2, Upload, UsersRound, X } from 'lucide-react'
import {
  addLibraryBook,
  archiveLibraryBook,
  createLibraryCategory,
  issueLibraryCopy,
  returnLibraryCopy,
  updateLibraryBook,
} from '@/app/library-actions'
import { addStudentNoteRecord, promoteOrTransferStudent } from '@/app/erp-actions'
import { createStudentDirect, importStudentsCsv } from '@/app/admin-actions'
import { PrivateFileUpload } from '@/components/private-file-upload'
import { hasPermission } from '@/lib/rbac-shared'
import { nepalDateKey } from '@/lib/nepal-date'
import type { FeeInvoice, LibraryCategory, StudentEnrollment, StudentNoteRecord } from '@/lib/erp-types'
import type { StaffMember } from '@/components/staff-workspace'

export type Student = {
  id: string
  admission_application_id: string | null
  admission_number: string
  full_name: string
  program: string
  active: boolean
  blood_group?: string | null
  roll_number?: string | null
  stream_name?: string | null
  batch_label?: string | null
  financial_hold?: boolean
  user_id?: string | null
  status?: string
  photo_file_id?: string | null
}
export type Book = {
  id: string
  title: string
  author: string
  isbn: string | null
  publisher: string | null
  category: string | null
  edition: string | null
  active?: boolean
  shelf_location?: string | null
}
export type Copy = { id: string; book_id: string; copy_number: string }
export type Loan = {
  id: string
  copy_id: string
  student_id: string | null
  staff_id?: string | null
  borrower_type?: 'student' | 'staff'
  issued_on: string
  due_on: string
  returned_at: string | null
  fine_paisa?: number
  fine_paid?: boolean
}
type Props = {
  email: string | null
  institutionId: string | null
  role: string | null
  books: Book[]
  copies: Copy[]
  loans: Loan[]
  students: Student[]
  staff?: StaffMember[]
  categories?: LibraryCategory[]
  loadError: boolean
  onSignIn: () => void
  onBack: () => void
}

const money = (paisa: number) =>
  `NPR ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function LibraryWorkspace({
  email,
  institutionId,
  role,
  books,
  copies,
  loans,
  students,
  staff = [],
  categories = [],
  loadError,
  onSignIn,
  onBack,
}: Props) {
  const router = useRouter()
  const [tab, setTab] = useState<'catalogue' | 'loans' | 'categories'>('catalogue')
  const [dialog, setDialog] = useState<'book' | 'edit_book' | 'loan' | 'category' | 'return_fine' | null>(null)
  const [editingBook, setEditingBook] = useState<Book | null>(null)
  const [returningLoan, setReturningLoan] = useState<Loan | null>(null)
  const [borrowerType, setBorrowerType] = useState<'student' | 'staff'>('student')
  const [fineNpr, setFineNpr] = useState('0')
  const [finePaid, setFinePaid] = useState(true)
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const canManage = hasPermission(role, 'library.manage')
  const authorized = Boolean(email && institutionId && (canManage || hasPermission(role, 'library.read')))

  const visibleBooks = books.filter(b => b.active !== false)
  const openLoans = loans.filter(loan => !loan.returned_at)
  const available = copies.filter(copy => !openLoans.some(loan => loan.copy_id === copy.id))
  const q = search.toLowerCase().trim()
  const filtered = visibleBooks.filter(book =>
    [book.title, book.author, book.isbn, book.category].some(value => value?.toLowerCase().includes(q))
  )
  const filteredLoans = loans.filter(loan => {
    if (!q) return true
    const copy = copies.find(item => item.id === loan.copy_id)
    const book = books.find(item => item.id === copy?.book_id)
    const student = students.find(item => item.id === loan.student_id)
    const member = staff.find(item => item.id === loan.staff_id)
    return [book?.title, copy?.copy_number, student?.full_name, student?.admission_number, member?.full_name].some(value =>
      value?.toLowerCase().includes(q)
    )
  })
  const today = nepalDateKey()

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!institutionId || !dialog || busy) return
    setBusy(true)
    setMessage('')
    try {
      const fd = new FormData(event.currentTarget)
      const result =
        dialog === 'book'
          ? await addLibraryBook(institutionId, fd)
          : dialog === 'edit_book' && editingBook
            ? await updateLibraryBook(institutionId, editingBook.id, fd)
            : dialog === 'category'
              ? await createLibraryCategory(institutionId, fd)
              : await issueLibraryCopy(institutionId, fd)
      if (result.error) setMessage(result.error)
      else {
        setMessage(
          dialog === 'book'
            ? 'Book and copies registered.'
            : dialog === 'edit_book'
              ? 'Book updated.'
              : dialog === 'category'
                ? 'Category added.'
                : 'Book issued successfully.'
        )
        setDialog(null)
        router.refresh()
      }
    } catch {
      setMessage('The request could not be completed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function confirmReturn(e: React.FormEvent) {
    e.preventDefault()
    if (!institutionId || !returningLoan || busy) return
    setBusy(true)
    setMessage('')
    const res = await returnLibraryCopy(institutionId, returningLoan.id, fineNpr, finePaid)
    setBusy(false)
    if (res.error) setMessage(res.error)
    else {
      setDialog(null)
      setReturningLoan(null)
      setMessage('Return recorded. Copy is available again.')
      router.refresh()
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <span>Operations</span>
            <span>/</span>
            <span>Library</span>
          </div>
          <div className="title-line">
            <h1>Library</h1>
            <span className="live-badge">
              <span /> COLLECTION
            </span>
          </div>
          <p>Catalogue inventory, student &amp; teacher circulation, overdue fines, and reports.</p>
        </div>
        {canManage && !loadError ? (
          <div className="library-actions">
            <a className="outline-button" href={`/api/exports/library-overdue?institutionId=${encodeURIComponent(institutionId!)}`}>
              <Download size={14} /> Overdue CSV
            </a>
            <button type="button" className="outline-button" onClick={() => { setMessage(''); setDialog('loan') }}>
              Issue a copy
            </button>
            <button type="button" className="primary-button" onClick={() => { setMessage(''); setDialog('book') }}>
              <Plus size={15} /> Register book
            </button>
          </div>
        ) : (
          <button type="button" className="outline-button" onClick={onBack}>
            Back to overview
          </button>
        )}
      </div>

      {!authorized ? (
        <section className="module-empty panel">
          <span className="module-icon"><BookOpen size={22} /></span>
          <h2>{email ? 'Library access is unavailable' : 'Sign in to access the library'}</h2>
          <p>Library catalogue and circulation records require authorized access.</p>
          {!email && (
            <button type="button" className="primary-button" onClick={onSignIn}>
              Sign in <ArrowRight size={15} />
            </button>
          )}
        </section>
      ) : loadError ? (
        <div className="empty-row panel" role="alert">Library records could not be loaded. Refresh the page to try again.</div>
      ) : (
        <>
          <div className="metrics library-metrics">
            <article className="metric">
              <div className="metric-top"><span>Titles</span><BookOpen size={16} /></div>
              <strong className="tabular">{visibleBooks.length}</strong>
              <small>{categories.length} categories</small>
            </article>
            <article className="metric">
              <div className="metric-top"><span>Available copies</span></div>
              <strong className="tabular">{available.length}</strong>
              <small>Ready to issue</small>
            </article>
            <article className="metric">
              <div className="metric-top"><span>On loan</span></div>
              <strong className="tabular">{openLoans.length}</strong>
              <small>Students &amp; teachers</small>
            </article>
            <article className="metric">
              <div className="metric-top"><span>Overdue</span></div>
              <strong className="tabular">{openLoans.filter(loan => loan.due_on < today).length}</strong>
              <small>Past return due date</small>
            </article>
          </div>

          {message && !dialog && <p className="admission-message" role="status">{message}</p>}

          <section className="panel">
            <div className="library-toolbar">
              <div className="library-tabs" aria-label="Library views">
                <button type="button" aria-pressed={tab === 'catalogue'} onClick={() => setTab('catalogue')}>
                  Book catalogue ({visibleBooks.length})
                </button>
                <button type="button" aria-pressed={tab === 'loans'} onClick={() => setTab('loans')}>
                  Loans &amp; returns ({loans.length})
                </button>
                {canManage && (
                  <button type="button" aria-pressed={tab === 'categories'} onClick={() => setTab('categories')}>
                    Categories ({categories.length})
                  </button>
                )}
              </div>
              <label className="library-search">
                <Search size={15} />
                <span className="sr-only">Search library</span>
                <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search title, author, ISBN or borrower" />
              </label>
            </div>

            {tab === 'catalogue' ? (
              filtered.length === 0 ? (
                <div className="empty-row">{visibleBooks.length ? 'No books match your search.' : 'No books registered yet.'}</div>
              ) : (
                <div className="admission-table-wrap">
                  <table className="admission-table">
                    <thead>
                      <tr>
                        <th>TITLE / ISBN</th>
                        <th>AUTHOR</th>
                        <th>CATEGORY / SHELF</th>
                        <th>AVAILABLE</th>
                        <th>COPIES</th>
                        {canManage && <th>ACTIONS</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map(book => {
                        const bookCopies = copies.filter(copy => copy.book_id === book.id)
                        const availCount = bookCopies.filter(copy => available.some(item => item.id === copy.id)).length
                        return (
                          <tr key={book.id}>
                            <td>
                              <strong>{book.title}</strong>
                              <small className="mono">{book.isbn || 'No ISBN'}{book.edition ? ` · ${book.edition}` : ''}</small>
                            </td>
                            <td>{book.author}</td>
                            <td>{book.category || '—'}{book.shelf_location ? ` · ${book.shelf_location}` : ''}</td>
                            <td className="tabular">
                              <span className={`status-pill ${availCount > 0 ? 'status-approved' : 'status-pending'}`}>
                                {availCount} available
                              </span>
                            </td>
                            <td className="tabular">{bookCopies.length}</td>
                            {canManage && (
                              <td>
                                <div className="review-actions">
                                  <button type="button" onClick={() => { setEditingBook(book); setDialog('edit_book') }}>
                                    <Edit3 size={12} /> Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm(`Archive "${book.title}"?`)) {
                                        archiveLibraryBook(institutionId!, book.id).then(() => router.refresh())
                                      }
                                    }}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : tab === 'categories' ? (
              <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>Book Categories</strong>
                  <button type="button" className="outline-button" onClick={() => setDialog('category')}>+ Add category</button>
                </div>
                <div className="foundation-list">
                  {categories.map(cat => (
                    <div key={cat.id} className="foundation-row">
                      <span><strong>{cat.name}</strong><small>{cat.description || 'Library subject category'}</small></span>
                      <span className="foundation-status">{visibleBooks.filter(b => b.category === cat.name).length} titles</span>
                    </div>
                  ))}
                  {categories.length === 0 && <div className="empty-row">No custom categories defined yet.</div>}
                </div>
              </div>
            ) : filteredLoans.length === 0 ? (
              <div className="empty-row">{loans.length ? 'No loans match your search.' : 'No books have been issued yet.'}</div>
            ) : (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr><th>BOOK / COPY</th><th>BORROWER</th><th>ISSUED</th><th>DUE</th><th>FINE</th><th>STATUS</th>{canManage && <th>ACTION</th>}</tr>
                  </thead>
                  <tbody>
                    {filteredLoans.map(loan => {
                      const copy = copies.find(item => item.id === loan.copy_id)
                      const book = books.find(item => item.id === copy?.book_id)
                      const student = students.find(item => item.id === loan.student_id)
                      const staffMember = staff.find(item => item.id === loan.staff_id)
                      const isOverdue = !loan.returned_at && loan.due_on < today
                      return (
                        <tr key={loan.id}>
                          <td><strong>{book?.title || 'Book'}</strong><small className="mono">{copy?.copy_number}</small></td>
                          <td>
                            {loan.borrower_type === 'staff' ? (
                              <><strong>{staffMember?.full_name || 'Teacher / Staff'}</strong><small className="mono">{staffMember?.employee_number} · Staff</small></>
                            ) : (
                              <><strong>{student?.full_name || 'Student'}</strong><small className="mono">{student?.admission_number}</small></>
                            )}
                          </td>
                          <td className="mono" style={{ fontSize: 11.5 }}>{loan.issued_on}</td>
                          <td className="mono" style={{ fontSize: 11.5 }}>{loan.due_on}</td>
                          <td className="tabular">{loan.fine_paisa ? money(loan.fine_paisa) : '—'}</td>
                          <td>
                            <span className={`status-pill ${loan.returned_at ? 'status-approved' : isOverdue ? 'status-rejected' : ''}`}>
                              {loan.returned_at ? 'Returned' : isOverdue ? 'Overdue' : 'On loan'}
                            </span>
                          </td>
                          {canManage && (
                            <td>
                              {!loan.returned_at && (
                                <button
                                  type="button"
                                  className="outline-button"
                                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                                  onClick={() => {
                                    setReturningLoan(loan)
                                    const daysLate = isOverdue
                                      ? Math.max(0, Math.floor((Date.parse(today) - Date.parse(loan.due_on)) / 86400000))
                                      : 0
                                    setFineNpr(String(daysLate * 10))
                                    setFinePaid(daysLate === 0)
                                    setDialog('return_fine')
                                  }}
                                >
                                  Record return
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {dialog === 'return_fine' && returningLoan && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)}><X size={18} /></button>
            <p className="eyebrow">BOOK RETURN</p>
            <h2>Confirm return &amp; overdue fine</h2>
            <form className="admission-form" onSubmit={confirmReturn}>
              <div className="admission-fields">
                <label>Overdue fine (NPR)<input type="number" step="0.01" min="0" value={fineNpr} onChange={e => setFineNpr(e.target.value)} /></label>
                <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" checked={finePaid} onChange={e => setFinePaid(e.target.checked)} /> Fine collected / settled
                </label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>Record return</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {(dialog === 'book' || dialog === 'edit_book' || dialog === 'loan' || dialog === 'category') && canManage && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={event => event.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)} disabled={busy}><X size={18} /></button>
            <p className="eyebrow">LIBRARY MANAGEMENT</p>
            <h2>
              {dialog === 'book' ? 'Register a book' : dialog === 'edit_book' ? 'Edit book details' : dialog === 'category' ? 'Create library category' : 'Issue a copy'}
            </h2>
            <form onSubmit={submit} className="admission-form">
              <div className="admission-fields">
                {(dialog === 'book' || dialog === 'edit_book') && (
                  <>
                    <label>Title<input name="title" required maxLength={200} defaultValue={dialog === 'edit_book' ? editingBook?.title : ''} autoFocus /></label>
                    <label>Author<input name="author" required maxLength={150} defaultValue={dialog === 'edit_book' ? editingBook?.author : ''} /></label>
                    <label>ISBN<input name="isbn" maxLength={32} defaultValue={dialog === 'edit_book' ? editingBook?.isbn ?? '' : ''} /></label>
                    <label>Publisher<input name="publisher" maxLength={150} defaultValue={dialog === 'edit_book' ? editingBook?.publisher ?? '' : ''} /></label>
                    <label>Category<input name="category" maxLength={100} defaultValue={dialog === 'edit_book' ? editingBook?.category ?? '' : ''} /></label>
                    <label>Edition<input name="edition" maxLength={100} defaultValue={dialog === 'edit_book' ? editingBook?.edition ?? '' : ''} /></label>
                    {dialog === 'book' ? (
                      <label>Number of copies<input name="quantity" type="number" min={1} max={100} defaultValue={1} required /></label>
                    ) : (
                      <label>Shelf location<input name="shelfLocation" maxLength={80} defaultValue={editingBook?.shelf_location ?? ''} /></label>
                    )}
                  </>
                )}
                {dialog === 'category' && (
                  <>
                    <label className="field-wide">Category name<input name="name" required maxLength={100} /></label>
                    <label className="field-wide">Description<input name="description" maxLength={300} /></label>
                  </>
                )}
                {dialog === 'loan' && (
                  <>
                    <label className="field-wide">
                      Available copy
                      <select name="copy" required defaultValue="">
                        <option value="" disabled>Select a copy</option>
                        {available.map(copy => (
                          <option key={copy.id} value={copy.id}>{books.find(b => b.id === copy.book_id)?.title} — {copy.copy_number}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Borrower type
                      <select name="borrowerType" value={borrowerType} onChange={e => setBorrowerType(e.target.value as 'student' | 'staff')}>
                        <option value="student">Student</option>
                        <option value="staff">Teacher / Staff</option>
                      </select>
                    </label>
                    <label>Due date<input name="due" type="date" min={today} required /></label>
                    {borrowerType === 'student' ? (
                      <label className="field-wide">
                        Student
                        <select name="student" required defaultValue="">
                          <option value="" disabled>Select student</option>
                          {students.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.full_name} — {s.admission_number}</option>)}
                        </select>
                      </label>
                    ) : (
                      <label className="field-wide">
                        Teacher / Staff
                        <select name="staffId" required defaultValue="">
                          <option value="" disabled>Select staff member</option>
                          {staff.filter(s => s.employment_status === 'active').map(s => <option key={s.id} value={s.id}>{s.full_name} — {s.employee_number}</option>)}
                        </select>
                      </label>
                    )}
                  </>
                )}
              </div>
              {message && <p className="form-error" role="alert">{message}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Confirm'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}

export function StudentsWorkspace({
  students,
  email,
  institutionId,
  role,
  loadError,
  onBack,
  onSignIn,
  records,
  exams,
  marks,
  enrollments = [],
  invoices = [],
  studentNotes = [],
  academicYears = [],
  programs = [],
  classes = [],
  sections = [],
}: {
  students: Student[]
  email: string | null
  institutionId?: string | null
  role: string | null
  loadError: boolean
  onBack: () => void
  onSignIn: () => void
  records: { student_id: string; attendance_date: string; status: string }[]
  exams: { id: string; title: string; subject: string; program: string; exam_date: string; maximum_marks: number }[]
  marks: { id: string; examination_id: string; student_id: string; marks: number }[]
  enrollments?: StudentEnrollment[]
  invoices?: FeeInvoice[]
  studentNotes?: StudentNoteRecord[]
  academicYears?: { id: string; name: string }[]
  programs?: { id: string; name: string }[]
  classes?: { id: string; name: string; program_id: string }[]
  sections?: { id: string; class_id: string; code: string }[]
}) {
  const router = useRouter()
  const canEdit = Boolean(institutionId && hasPermission(role, 'students.write'))
  const authorized = Boolean(email && role && (hasPermission(role, 'students.read') || role === 'student' || role === 'parent'))

  const [search, setSearch] = useState('')
  const [programFilter, setProgramFilter] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [dossierTab, setDossierTab] = useState<'overview' | 'history' | 'finance' | 'notes'>('overview')
  const [dialog, setDialog] = useState<'promote' | 'note' | 'create_student' | 'csv_import' | null>(null)
  const [csvText, setCsvText] = useState('full_name,admission_number,roll_number,program,email,phone,date_of_birth\n')
  const [photoFileId, setPhotoFileId] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const programNames = [...new Set(students.map(s => s.program))].sort()
  const filtered = students.filter(student => {
    const matchesProgram = !programFilter || student.program === programFilter
    const matchesQuery = [student.full_name, student.admission_number, student.program, student.roll_number ?? ''].some(value =>
      value.toLowerCase().includes(search.toLowerCase().trim())
    )
    return matchesProgram && matchesQuery
  })

  const activeStudent = filtered.find(student => student.id === selectedId) ?? filtered[0]
  const studentExams = activeStudent ? exams.filter(exam => exam.program === activeStudent.program) : []
  const studentMarks = activeStudent ? marks.filter(mark => mark.student_id === activeStudent.id) : []
  const completedExams = studentExams
    .flatMap(exam => {
      const mark = studentMarks.find(item => item.examination_id === exam.id)
      return mark ? [{ exam, mark }] : []
    })
    .sort((a, b) => b.exam.exam_date.localeCompare(a.exam.exam_date))

  const averageScore = completedExams.length
    ? Math.round(
        completedExams.reduce((total, result) => total + (result.mark.marks / result.exam.maximum_marks) * 100, 0) /
          completedExams.length
      )
    : null
  const studentAttendance = activeStudent ? records.filter(record => record.student_id === activeStudent.id) : []
  const attended = studentAttendance.filter(record => ['present', 'late'].includes(record.status)).length
  const attendanceRate = studentAttendance.length ? Math.round((attended / studentAttendance.length) * 100) : null
  const studentEnrollments = activeStudent ? enrollments.filter(e => e.student_id === activeStudent.id) : []
  const studentInvoices = activeStudent ? invoices.filter(i => i.student_id === activeStudent.id) : []
  const studentNotesList = activeStudent ? studentNotes.filter(n => n.student_id === activeStudent.id) : []

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <span>Academics</span>
            <span>/</span>
            <span>Students</span>
          </div>
          <div className="title-line">
            <h1>Student Information System</h1>
            <span className="live-badge">
              <span /> SIS REGISTER
            </span>
          </div>
          <p>Student profiles, CSV import/export, class placement, enrollment history, marksheets, and dossiers.</p>
        </div>
        <div className="library-actions">
          {authorized && institutionId && (
            <>
              <a className="outline-button" href={`/api/exports/students?institutionId=${encodeURIComponent(institutionId)}`}>
                <Download size={14} /> Export CSV
              </a>
              {canEdit && (
                <>
                  <button type="button" className="outline-button" onClick={() => { setMsg(''); setDialog('csv_import') }}>
                    <Upload size={14} /> Import CSV
                  </button>
                  <button type="button" className="primary-button" onClick={() => { setMsg(''); setPhotoFileId(''); setDialog('create_student') }}>
                    <Plus size={14} /> Add student
                  </button>
                </>
              )}
            </>
          )}
          <button type="button" className="outline-button" onClick={onBack}>
            Back to overview
          </button>
        </div>
      </div>

      {!authorized ? (
        <section className="module-empty panel">
          <span className="module-icon"><UsersRound size={22} /></span>
          <h2>{email ? 'Student access is unavailable' : 'Sign in to view students'}</h2>
          <p>Student records are restricted to authorized institutional users.</p>
          {!email && (
            <button type="button" className="primary-button" onClick={onSignIn}>
              Sign in <ArrowRight size={15} />
            </button>
          )}
        </section>
      ) : loadError ? (
        <div className="empty-row panel" role="alert">Student records could not be loaded.</div>
      ) : (
        <>
          {msg && !dialog && <p className="admission-message">{msg}</p>}

          {activeStudent && (
            <section className="panel" style={{ padding: 22 }}>
              <div className="student-profile-heading" style={{ flexWrap: 'wrap', gap: 16 }}>
                <span className="student-avatar" aria-hidden="true">
                  {activeStudent.full_name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}
                </span>
                <div>
                  <small>STUDENT INFORMATION RECORD</small>
                  <h2>{activeStudent.full_name}</h2>
                  <p>
                    {activeStudent.program}
                    {activeStudent.stream_name ? ` (${activeStudent.stream_name})` : ''} ·{' '}
                    <span className="mono">{activeStudent.admission_number}</span>
                    {activeStudent.roll_number ? ` · Roll #${activeStudent.roll_number}` : ''}
                  </p>
                </div>
                <div className="library-actions" style={{ marginLeft: 'auto' }}>
                  <a className="outline-button" href={`/api/marksheets/${activeStudent.id}`}>
                    <Download size={13} /> PDF Marksheet
                  </a>
                  <button type="button" className="outline-button" onClick={() => window.print()}>
                    <Printer size={13} /> Print Dossier
                  </button>
                  {canEdit && (
                    <>
                      <button type="button" className="outline-button" onClick={() => setDialog('note')}>
                        <Plus size={13} /> Add note
                      </button>
                      <button type="button" className="primary-button" onClick={() => setDialog('promote')}>
                        Promote / Transfer
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="library-tabs" style={{ marginTop: 18 }}>
                <button type="button" aria-pressed={dossierTab === 'overview'} onClick={() => setDossierTab('overview')}>Overview &amp; Exams</button>
                <button type="button" aria-pressed={dossierTab === 'history'} onClick={() => setDossierTab('history')}>Academic History ({studentEnrollments.length})</button>
                <button type="button" aria-pressed={dossierTab === 'finance'} onClick={() => setDossierTab('finance')}>Invoices ({studentInvoices.length})</button>
                <button type="button" aria-pressed={dossierTab === 'notes'} onClick={() => setDossierTab('notes')}>Documents &amp; Notes ({studentNotesList.length})</button>
              </div>

              {dossierTab === 'overview' && (
                <div className="student-insights" style={{ marginTop: 18, marginBottom: 0 }}>
                  <div className="student-stat-row" style={{ marginTop: 0 }}>
                    <div>
                      <small>Average score</small>
                      <strong>{averageScore === null ? '—' : `${averageScore}%`}</strong>
                      <span>{completedExams.length} recorded exams</span>
                    </div>
                    <div>
                      <small>Attendance</small>
                      <strong>{attendanceRate === null ? '—' : `${attendanceRate}%`}</strong>
                      <span>{studentAttendance.length} attendance records</span>
                    </div>
                    <div>
                      <small>Batch / Program</small>
                      <strong className="student-program-value">{activeStudent.batch_label || activeStudent.program}</strong>
                      <span>{activeStudent.financial_hold ? 'Financial hold active' : 'Good standing'}</span>
                    </div>
                  </div>
                  <div>
                    {completedExams.length ? (
                      <div className="student-result-list" style={{ marginTop: 0 }}>
                        {completedExams.slice(0, 4).map(({ exam, mark }) => {
                          const score = Math.round((mark.marks / exam.maximum_marks) * 100)
                          return (
                            <div className="student-result-row" key={mark.id}>
                              <div><strong>{exam.subject}</strong><small>{exam.title} · {exam.exam_date}</small></div>
                              <div className="student-score-track" aria-label={`${score}%`}><span style={{ width: `${score}%` }} /></div>
                              <b>{mark.marks}/{exam.maximum_marks}</b>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="student-empty">Exam results will appear here when recorded.</p>
                    )}
                  </div>
                </div>
              )}

              {dossierTab === 'history' && (
                <div className="admission-table-wrap" style={{ marginTop: 14 }}>
                  {studentEnrollments.length === 0 ? (
                    <p className="student-empty">No historical enrollment entries recorded yet.</p>
                  ) : (
                    <table className="admission-table">
                      <thead><tr><th>ACADEMIC YEAR</th><th>CLASS / PROGRAM</th><th>ROLL</th><th>ENROLLED</th><th>STATUS</th><th>REMARKS</th></tr></thead>
                      <tbody>
                        {studentEnrollments.map(en => (
                          <tr key={en.id}>
                            <td><strong>{academicYears.find(y => y.id === en.academic_year_id)?.name ?? 'Year'}</strong></td>
                            <td>{classes.find(c => c.id === en.class_id)?.name ?? programs.find(p => p.id === en.program_id)?.name ?? activeStudent.program}</td>
                            <td className="mono">{en.roll_number ?? '—'}</td>
                            <td className="mono">{en.enrolled_on}</td>
                            <td><span className={`status-pill ${en.status === 'active' ? 'status-approved' : ''}`}>{en.status}</span></td>
                            <td>{en.remarks ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {dossierTab === 'finance' && (
                <div className="admission-table-wrap" style={{ marginTop: 14 }}>
                  {studentInvoices.length === 0 ? (
                    <p className="student-empty">No fee invoices generated for this student.</p>
                  ) : (
                    <table className="admission-table">
                      <thead><tr><th>INVOICE</th><th>DUE DATE</th><th>TOTAL</th><th>PAID</th><th>BALANCE</th><th>STATUS</th></tr></thead>
                      <tbody>
                        {studentInvoices.map(inv => (
                          <tr key={inv.id}>
                            <td className="mono"><strong>{inv.invoice_number}</strong></td>
                            <td className="mono">{inv.due_date}</td>
                            <td className="tabular">{money(inv.total_paisa)}</td>
                            <td className="tabular">{money(inv.paid_paisa)}</td>
                            <td className="tabular"><strong>{money(Math.max(0, inv.total_paisa - inv.paid_paisa))}</strong></td>
                            <td><span className={`status-pill ${inv.status === 'paid' ? 'status-approved' : inv.status === 'overdue' ? 'status-rejected' : 'status-pending'}`}>{inv.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {dossierTab === 'notes' && (
                <div style={{ marginTop: 14 }}>
                  {studentNotesList.length === 0 ? (
                    <p className="student-empty">No documents, certificates, or remarks recorded yet.</p>
                  ) : (
                    <div className="foundation-list">
                      {studentNotesList.map(n => (
                        <div className="foundation-row" key={n.id}>
                          <span><strong>{n.title}</strong><small>{n.details || 'No additional notes'} · <span className="mono">{n.recorded_on}</span></small></span>
                          <span className="foundation-status">{n.record_type}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          <section className="panel student-register-panel">
            <div className="library-toolbar">
              <div>
                <h2>Student register</h2>
                <p>{students.length} registered · click any student to inspect their full dossier</p>
              </div>
              <div className="register-filters">
                <select className="register-select" aria-label="Filter by program" value={programFilter} onChange={e => setProgramFilter(e.target.value)}>
                  <option value="">All programs</option>
                  {programNames.map(item => <option key={item} value={item}>{item}</option>)}
                </select>
                <label className="library-search">
                  <Search size={15} />
                  <span className="sr-only">Search students</span>
                  <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search students" />
                </label>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="empty-row">{students.length ? 'No students match your search.' : 'No students have been registered yet.'}</div>
            ) : (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead><tr><th>STUDENT</th><th>ADMISSION NO</th><th>PROGRAM / STREAM</th><th>ATTENDANCE</th><th>STATUS</th></tr></thead>
                  <tbody>
                    {filtered.map(student => {
                      const attendanceCount = records.filter(record => record.student_id === student.id).length
                      const isSelected = student.id === activeStudent?.id
                      return (
                        <tr key={student.id} className={isSelected ? 'student-row-selected' : ''}>
                          <td>
                            <button type="button" className="student-name-button" onClick={() => setSelectedId(student.id)} aria-pressed={isSelected}>
                              <strong>{student.full_name}</strong>
                              <small>{isSelected ? 'Viewing dossier' : 'Inspect dossier'}</small>
                            </button>
                          </td>
                          <td className="mono" style={{ fontSize: 11.5 }}>{student.admission_number}</td>
                          <td>{student.program}{student.stream_name && <small>{student.stream_name}</small>}</td>
                          <td className="tabular">{attendanceCount} records</td>
                          <td><span className={`status-pill ${student.active ? 'status-approved' : 'status-rejected'}`}>{student.active ? 'Active' : 'Inactive'}</span></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {dialog === 'create_student' && canEdit && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)} disabled={busy}><X size={18} /></button>
            <p className="eyebrow">STUDENT REGISTRATION</p>
            <h2>Add student record</h2>
            <form
              className="admission-form"
              onSubmit={async e => {
                e.preventDefault()
                setBusy(true)
                setMsg('')
                const fd = new FormData(e.currentTarget)
                if (photoFileId) fd.set('photoFileId', photoFileId)
                const res = await createStudentDirect(institutionId!, fd)
                setBusy(false)
                if (res.error) setMsg(res.error)
                else {
                  setDialog(null)
                  setMsg('Student registered successfully.')
                  router.refresh()
                }
              }}
            >
              <div className="admission-fields">
                <label>Full name<input name="fullName" required maxLength={150} /></label>
                <label>Admission number<input name="admissionNumber" maxLength={40} placeholder="Auto-generated if blank" /></label>
                <label>Roll number<input name="rollNumber" maxLength={30} /></label>
                <label>Program<input name="program" required maxLength={140} placeholder="e.g. BBA / +2 Science" /></label>
                <label>Class<select name="classId" defaultValue=""><option value="">Unassigned</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <label>Section<select name="sectionId" defaultValue=""><option value="">Unassigned</option>{sections.map(s => <option key={s.id} value={s.id}>{s.code}</option>)}</select></label>
                <label>Academic year<select name="academicYearId" defaultValue={academicYears[0]?.id ?? ''}><option value="">Select year</option>{academicYears.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}</select></label>
                <label>Date of birth<input name="dateOfBirth" type="date" /></label>
                <label>Email<input name="email" type="email" maxLength={254} /></label>
                <label>Phone<input name="phone" type="tel" maxLength={40} /></label>
                <label>Guardian name<input name="guardianName" maxLength={150} /></label>
                <label>Guardian phone<input name="guardianPhone" type="tel" maxLength={40} /></label>
                <label className="field-wide">Address<input name="address" maxLength={500} /></label>
                {institutionId && (
                  <div className="field-wide">
                    <PrivateFileUpload
                      institutionId={institutionId}
                      entityType="student_photo"
                      accept="image/jpeg,image/png,image/webp"
                      label="Upload student photograph"
                      onUploaded={f => setPhotoFileId(f.fileId)}
                    />
                  </div>
                )}
              </div>
              {msg && <p className="form-error">{msg}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Register student'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {dialog === 'csv_import' && canEdit && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)} disabled={busy}><X size={18} /></button>
            <p className="eyebrow">BULK IMPORT</p>
            <h2>Import students from CSV</h2>
            <p className="login-copy">Required header: <code>full_name</code>. Optional: <code>admission_number, roll_number, program, email, phone, date_of_birth, address</code>.</p>
            <form
              className="admission-form"
              onSubmit={async e => {
                e.preventDefault()
                setBusy(true)
                setMsg('')
                const res = await importStudentsCsv(institutionId!, csvText, programs[0]?.name ?? 'General')
                setBusy(false)
                if (res.error) setMsg(res.error)
                else {
                  setDialog(null)
                  setMsg(`Imported ${res.importedCount} students (${res.skippedCount} skipped).`)
                  router.refresh()
                }
              }}
            >
              <div className="admission-fields">
                <label className="field-wide">
                  Upload .csv file
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={async e => {
                      const f = e.target.files?.[0]
                      if (f) setCsvText(await f.text())
                    }}
                  />
                </label>
                <label className="field-wide">
                  CSV content
                  <textarea rows={7} value={csvText} onChange={e => setCsvText(e.target.value)} required />
                </label>
              </div>
              {msg && <p className="form-error">{msg}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Importing…' : 'Run CSV import'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {(dialog === 'promote' || dialog === 'note') && activeStudent && canEdit && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)} disabled={busy}><X size={18} /></button>
            <p className="eyebrow">STUDENT RECORD</p>
            <h2>{dialog === 'promote' ? `Academic progression · ${activeStudent.full_name}` : `Add note · ${activeStudent.full_name}`}</h2>
            <form
              className="admission-form"
              onSubmit={async e => {
                e.preventDefault()
                setBusy(true)
                setMsg('')
                const fd = new FormData(e.currentTarget)
                const res =
                  dialog === 'promote'
                    ? await promoteOrTransferStudent(institutionId!, fd)
                    : await addStudentNoteRecord(institutionId!, fd)
                setBusy(false)
                if (res.error) setMsg(res.error)
                else {
                  setDialog(null)
                  setMsg(dialog === 'promote' ? 'Student progression recorded.' : 'Student record note saved.')
                  router.refresh()
                }
              }}
            >
              <input type="hidden" name="studentId" value={activeStudent.id} />
              <div className="admission-fields">
                {dialog === 'promote' ? (
                  <>
                    <label>
                      Progression outcome
                      <select name="status" defaultValue="promoted">
                        <option value="promoted">Promote to next class</option>
                        <option value="transferred">Transfer class / section</option>
                        <option value="repeated">Repeat year / grade</option>
                        <option value="graduated">Graduate</option>
                        <option value="withdrawn">Withdraw</option>
                      </select>
                    </label>
                    <label>
                      Target Academic Year
                      <select name="academicYearId" required defaultValue={academicYears[0]?.id ?? ''}>
                        {academicYears.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
                      </select>
                    </label>
                    <label>
                      Target Program
                      <select name="programId" defaultValue=""><option value="">Keep current</option>{programs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                    </label>
                    <label>
                      Target Class
                      <select name="classId" defaultValue=""><option value="">Keep current</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                    </label>
                    <label className="field-wide">Remarks<input name="remarks" placeholder="Promoted with honors" /></label>
                  </>
                ) : (
                  <>
                    <label>
                      Record type
                      <select name="recordType" defaultValue="certificate">
                        <option value="certificate">Certificate</option>
                        <option value="document">Document</option>
                        <option value="discipline">Discipline</option>
                        <option value="medical">Medical note</option>
                        <option value="remark">General remark</option>
                      </select>
                    </label>
                    <label>Title<input name="title" required maxLength={160} /></label>
                    <label className="field-wide">Details<textarea name="details" rows={3} maxLength={600} /></label>
                  </>
                )}
              </div>
              {msg && <p className="form-error">{msg}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
