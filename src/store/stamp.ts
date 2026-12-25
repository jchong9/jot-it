/** A time as part of a file name. In order by name is in order of time. */
export const stampOf = (time: number) => new Date(time).toISOString().replaceAll(':', '-')
export function stampToTime(stamp: string): number | null {
  const time = Date.parse(stamp.replace(/T(\d\d)-(\d\d)-/, 'T$1:$2:'))
  return Number.isNaN(time) ? null : time
}
