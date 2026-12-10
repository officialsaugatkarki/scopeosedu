'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { cleanTextField, dateSchema, parsePaisa, uuidSchema } from '@/lib/validation'

export async function addLibraryBook(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'library.manage')
  if (!ctx) return { error: 'Library access is required.' }

  const title = cleanTextField(form, 'title', 200, true)
  const author = cleanTextField(form, 'author', 150, true)
  const isbn = cleanTextField(form, 'isbn', 32)
  const publisher = cleanTextField(form, 'publisher', 150)
  const category = cleanTextField(form, 'category', 100)
  const edition = cleanTextField(form, 'edition', 100)
  const quantity = Number(form.get('quantity'))

  if (
    [title, author, isbn, publisher, category, edition].some(v => v === undefined) ||
    !title ||
    !author ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 100
  ) {
    return { error: 'Check the book details and enter between 1 and 100 copies.' }
  }

  const { data: bookId, error } = await ctx.client.rpc('register_library_book', {
    p_institution: institutionId,
    p_title: title,
    p_author: author,
    p_isbn: isbn || '',
    p_publisher: publisher || '',
    p_category: category || '',
    p_edition: edition || '',
    p_quantity: quantity,
  })

  if (error) return { error: 'The book could not be registered. Please try again.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Library',
    actionName: 'BOOK_REGISTERED',
    resourceType: 'library_book',
    resourceId: typeof bookId === 'string' ? bookId : null,
    metadata: { title, quantity },
    summary: `Registered book "${title}" with ${quantity} copies`,
  })

  revalidatePath('/')
  return {}
}

export async function updateLibraryBook(
  institutionId: string,
  bookId: string,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'library.manage')
  if (!ctx || !uuidSchema.safeParse(bookId).success) return { error: 'Library access is required.' }

  const title = cleanTextField(form, 'title', 200, true)
  const author = cleanTextField(form, 'author', 150, true)
  const isbn = cleanTextField(form, 'isbn', 32)
  const publisher = cleanTextField(form, 'publisher', 150)
  const category = cleanTextField(form, 'category', 100)
  const edition = cleanTextField(form, 'edition', 100)
  const shelfLocation = cleanTextField(form, 'shelfLocation', 80)

  if (!title || !author) return { error: 'Title and author are required.' }

  const { error } = await ctx.client
    .from('library_books')
    .update({
      title,
      author,
      isbn: isbn || null,
      publisher: publisher || null,
      category: category || null,
      edition: edition || null,
      shelf_location: shelfLocation || null,
    })
    .eq('institution_id', institutionId)
    .eq('id', bookId)

  if (error) return { error: 'Book details could not be updated.' }

  revalidatePath('/')
  return {}
}

export async function archiveLibraryBook(institutionId: string, bookId: string): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'library.manage')
  if (!ctx || !uuidSchema.safeParse(bookId).success) return { error: 'Library access is required.' }

  const { error } = await ctx.client
    .from('library_books')
    .update({ active: false, archived_at: new Date().toISOString() })
    .eq('institution_id', institutionId)
    .eq('id', bookId)

  if (error) return { error: 'Book could not be archived.' }
  revalidatePath('/')
  return {}
}

export async function createLibraryCategory(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'library.manage')
  if (!ctx) return { error: 'Library access is required.' }

  const name = cleanTextField(form, 'name', 100, true)
  const description = cleanTextField(form, 'description', 300)
  if (!name) return { error: 'Enter a category name.' }

  const { error } = await ctx.client.from('library_categories').insert({
    institution_id: institutionId,
    name,
    description: description || null,
  })
  if (error) return { error: error.code === '23505' ? 'Category already exists.' : 'Could not save category.' }
  revalidatePath('/')
  return {}
}

export async function issueLibraryCopy(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'library.manage')
  if (!ctx) return { error: 'Library access is required.' }

  const copy = cleanTextField(form, 'copy', 36, true)
  const borrowerType = cleanTextField(form, 'borrowerType', 16) || 'student'
  const student = cleanTextField(form, 'student', 36)
  const staffId = cleanTextField(form, 'staffId', 36)
  const due = cleanTextField(form, 'due', 10, true)
  const notes = cleanTextField(form, 'notes', 300)

  if (
    !copy ||
    !uuidSchema.safeParse(copy).success ||
    !due ||
    !dateSchema.safeParse(due).success ||
    !['student', 'staff'].includes(borrowerType) ||
    (borrowerType === 'student' && (!student || !uuidSchema.safeParse(student).success)) ||
    (borrowerType === 'staff' && (!staffId || !uuidSchema.safeParse(staffId).success))
  ) {
    return { error: 'Select an available copy, borrower, and valid due date.' }
  }

  const { data: issueId, error } = await ctx.client.rpc('issue_library_copy_v2', {
    p_institution: institutionId,
    p_copy: copy,
    p_borrower_type: borrowerType,
    p_student: borrowerType === 'student' ? student : null,
    p_staff: borrowerType === 'staff' ? staffId : null,
    p_due: due,
    p_notes: notes || null,
  })

  if (error) {
    return { error: 'The loan could not be recorded. Check the due date and whether the copy is still available.' }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Library',
    actionName: 'BOOK_ISSUED',
    resourceType: 'library_issue',
    resourceId: typeof issueId === 'string' ? issueId : copy,
    metadata: { copyId: copy, borrowerType, due },
    summary: `Issued library copy to ${borrowerType}`,
  })

  revalidatePath('/')
  return {}
}

export async function returnLibraryCopy(
  institutionId: string,
  issueId: string,
  fineNpr?: string,
  finePaid = false
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'library.manage')
  if (!ctx || !uuidSchema.safeParse(issueId).success) return { error: 'Library access is required.' }

  let finePaisa = 0
  if (fineNpr && fineNpr.trim()) {
    const parsed = parsePaisa(fineNpr, true)
    if (parsed === null) return { error: 'Enter a valid fine amount.' }
    finePaisa = parsed
  }

  const { error } = await ctx.client.rpc('return_library_copy_v2', {
    p_issue: issueId,
    p_fine_paisa: finePaisa,
    p_fine_paid: finePaid,
  })
  if (error) return { error: 'The return could not be recorded. It may already have been returned.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Library',
    actionName: 'BOOK_RETURNED',
    resourceType: 'library_issue',
    resourceId: issueId,
    metadata: { finePaisa, finePaid },
    summary: `Recorded library book return${finePaisa > 0 ? ` with NPR ${(finePaisa / 100).toFixed(2)} fine` : ''}`,
  })

  revalidatePath('/')
  return {}
}
