/** Any list bullet: "-", "*", "+", "1." or "1)". */
const EMPTY_BULLET = /^\s*(?:[-*+]|\d+[.)])\s*$/
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s/

/** Splits a line into its indentation with any bullet, and the rest. */
export const LEAD = /^(\s*(?:(?:[-*+]|\d+[.)])\s+)?)(.*)$/
/** The date at the end of a lecture's heading. */
export const HEADING_DATE = /\s*\((\d{4}-\d{2}-\d{2})\)\s*$/

export const indentOf = (line: string) => /^\s*/.exec(line)![0]
/** The indentation of a line, with any bullet. */
export const leadOf = (line: string) => /^\s*(?:(?:[-*+]|\d+[.)])\s+)?/.exec(line)![0]
export const withoutLead = (line: string) => line.slice(leadOf(line).length)
export const isListItem = (line: string) => LIST_ITEM.test(line)
export const isEmptyBullet = (line: string) => EMPTY_BULLET.test(line)
/** A heading without its # marks. */
export const headingText = (line: string) => line.replace(/^#+\s*/, '').trim()
