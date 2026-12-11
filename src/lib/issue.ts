/** Day of the year, 1–366. Each day's first sheet carries this issue number. */
export function dayOfYear(now = new Date()): number {
  return Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 864e5)
}

/** "No. 042" — wraps every 365 issues. */
export function formatIssue(n: number): string {
  return 'No. ' + String((((n - 1) % 365) + 365) % 365 + 1).padStart(3, '0')
}
