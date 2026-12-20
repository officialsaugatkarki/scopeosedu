export type JoinLeaveInterval = {
  user_id: string
  student_id: string | null
  joined_at: string
  left_at: string | null
}

export type LiveAttendanceSummary = {
  userId: string
  studentId: string | null
  totalSeconds: number
  totalMinutes: number
  attendancePct: number
  sessionCount: number
  status: 'present' | 'late' | 'absent'
}

/**
 * Merges overlapping/rejoined join-leave intervals so opening a meeting link twice
 * or reconnecting does NOT double-count attendance duration.
 */
export function computeMergedDurationSeconds(
  intervals: { joined_at: string; left_at: string | null }[],
  classEndIso: string
): number {
  const endFallbackMs = Date.parse(classEndIso)
  const ranges: [number, number][] = []

  for (const iv of intervals) {
    const start = Date.parse(iv.joined_at)
    const rawEnd = iv.left_at ? Date.parse(iv.left_at) : endFallbackMs
    if (Number.isNaN(start) || Number.isNaN(rawEnd) || rawEnd <= start) continue
    ranges.push([start, rawEnd])
  }

  if (ranges.length === 0) return 0
  ranges.sort((a, b) => a[0] - b[0])

  const merged: [number, number][] = [ranges[0]]
  for (let i = 1; i < ranges.length; i++) {
    const last = merged[merged.length - 1]
    const cur = ranges[i]
    if (cur[0] <= last[1]) {
      last[1] = Math.max(last[1], cur[1])
    } else {
      merged.push(cur)
    }
  }

  const totalMs = merged.reduce((sum, [s, e]) => sum + (e - s), 0)
  return Math.max(0, Math.round(totalMs / 1000))
}

export function summarizeLiveAttendance(params: {
  sessions: JoinLeaveInterval[]
  scheduledDurationMinutes: number
  minAttendancePct: number
  classEndIso: string
}): LiveAttendanceSummary[] {
  const scheduledSec = Math.max(60, Math.round(params.scheduledDurationMinutes * 60))
  const threshold = Math.max(1, Math.min(100, params.minAttendancePct))

  const byUser = new Map<string, JoinLeaveInterval[]>()
  for (const s of params.sessions) {
    const list = byUser.get(s.user_id) ?? []
    list.push(s)
    byUser.set(s.user_id, list)
  }

  const summaries: LiveAttendanceSummary[] = []
  for (const [userId, userSessions] of byUser.entries()) {
    const totalSeconds = computeMergedDurationSeconds(userSessions, params.classEndIso)
    const totalMinutes = Math.round((totalSeconds / 60) * 10) / 10
    const attendancePct = Math.min(100, Math.round((totalSeconds / scheduledSec) * 100))
    const status: 'present' | 'late' | 'absent' =
      attendancePct >= threshold
        ? 'present'
        : attendancePct >= Math.max(25, Math.floor(threshold / 2))
          ? 'late'
          : 'absent'
    summaries.push({
      userId,
      studentId: userSessions.find(s => s.student_id)?.student_id ?? null,
      totalSeconds,
      totalMinutes,
      attendancePct,
      sessionCount: userSessions.length,
      status,
    })
  }
  return summaries
}
