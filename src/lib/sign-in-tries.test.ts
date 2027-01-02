// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { sql } from '@/lib/db'
import { clearTries, countTry } from '@/lib/sign-in-tries'

const IP = '203.0.113.5'
const OTHER_IP = '203.0.113.6'

interface Row {
  ip: string
  tries: number
  started_at: Date
  last_tried_at: Date
}
const rows = async () => [...(await sql<Row[]>`select * from sign_in_tries order by ip`)]
const age = (ip: string, minutes: number) => sql`
  update sign_in_tries set started_at = now() - ${minutes} * interval '1 minute', last_tried_at = now() - ${minutes} * interval '1 minute'
  where ip = ${ip}`
const tryTimes = async (times: number) => {
  const allowed: boolean[] = []
  for (let i = 0; i < times; i++) allowed.push(await countTry(IP))
  return allowed
}

beforeEach(() => sql`delete from sign_in_tries`)
afterAll(async () => {
  await sql`delete from sign_in_tries`
  await sql.end()
})

describe('the limit on sign-in tries (limit-sign-in-guesses)', () => {
  it('R1: allows 5 tries and refuses the 6th, for that IP only', async () => {
    expect(await tryTimes(6)).toEqual([true, true, true, true, true, false])
    expect(await countTry(OTHER_IP)).toBe(true)
  })

  it('R1: allows tries again 10 minutes after the first, however many were made while blocked', async () => {
    await tryTimes(5)
    await age(IP, 9)
    expect(await tryTimes(3)).toEqual([false, false, false])
    await sql`update sign_in_tries set started_at = started_at - interval '1 minute'`
    expect(await tryTimes(6)).toEqual([true, true, true, true, true, false])
  })

  it('R2: lets only 5 of 50 tries sent at once through', async () => {
    const allowed = await Promise.all(Array.from({ length: 50 }, () => countTry(IP)))
    expect(allowed.filter(Boolean)).toHaveLength(5)
  })

  it('R5: counts from the start again after a sign-in, with a full 10 minutes', async () => {
    await tryTimes(4)
    await age(IP, 9)
    await clearTries(IP)
    expect(await tryTimes(6)).toEqual([true, true, true, true, true, false])
    const [{ started_at }] = await rows()
    expect(Date.now() - started_at.getTime()).toBeLessThan(60_000)
  })

  it('R7: keeps one row per IP with its latest try, and never deletes one', async () => {
    await countTry(OTHER_IP)
    await age(OTHER_IP, 90 * 24 * 60)
    await tryTimes(5)
    await age(IP, 5)
    const [before] = await rows()
    expect(before).toMatchObject({ ip: IP, tries: 5 })

    await countTry(IP)
    const [refused] = await rows()
    expect(refused.started_at).toEqual(before.started_at)
    expect(refused.last_tried_at.getTime()).toBeGreaterThan(before.last_tried_at.getTime())

    await clearTries(IP)
    expect(await rows()).toMatchObject([{ ip: IP, tries: 0, last_tried_at: refused.last_tried_at }, { ip: OTHER_IP, tries: 1 }])
  })
})
