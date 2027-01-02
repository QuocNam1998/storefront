import { sql } from '@/lib/db'

// The limit on guessing the admin password, counted for each browser IP (decision 0017).

const MAX_TRIES = 5

/**
 * Records a try from this IP and tells whether its password may be checked: no more than 5 in the 10 minutes that began
 * with the first. One statement does both, so tries sent at the same moment are each counted (R2).
 */
export async function countTry(ip: string): Promise<boolean> {
  const over = sql`(t.tries = 0 or t.started_at <= now() - interval '10 minutes')`
  const [{ tries }] = await sql<{ tries: number }[]>`
    insert into sign_in_tries as t (ip) values (${ip})
    on conflict (ip) do update set
      tries = case when ${over} then 1 else t.tries + 1 end,
      started_at = case when ${over} then now() else t.started_at end,
      last_tried_at = now()
    returning tries`
  return tries <= MAX_TRIES
}

/** Starts this IP's count again after it signed in. Its row stays, as a record of its latest try (R7). */
export async function clearTries(ip: string) {
  await sql`update sign_in_tries set tries = 0 where ip = ${ip}`
}
