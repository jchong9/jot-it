import { expect, test } from 'vitest'
import { courseDataMerge } from '../../src/core/sync/courseData.ts'
import { isNotesFile } from '../../src/core/sync/files.ts'

test('only a course\'s own data files can be combined and synced', () => {
  for (const path of ['BIO/course.json', 'BIO/practice.json']) {
    expect(courseDataMerge(path)).toBeTypeOf('function')
    expect(isNotesFile(path)).toBe(true)
  }
  for (const path of ['course.json', 'BIO/other.json', 'BIO/images/course.json', 'BIO/constructor', 'BIO/toString']) {
    expect(courseDataMerge(path)).toBeUndefined()
    expect(isNotesFile(path)).toBe(false)
  }
})
