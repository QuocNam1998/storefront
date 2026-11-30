import { Suspense, type ReactNode } from 'react'

// Long enough that a normal load shows no skeleton, short enough that a slow one shows it quickly (R31).
export const WAIT_MS = 300

interface Props<T> {
  data: Promise<T>
  /** The page's skeleton, shown when the data takes longer than 300 ms. */
  fallback?: ReactNode
  children: (data: T) => ReactNode
}

async function Later<T>({ data, children }: Props<T>) {
  return children(await data)
}

/**
 * Renders the page once its data is ready. Data that settles within 300 ms renders straight away, so a failure answers
 * 500 and a missing item 404. Slower data streams in behind the skeleton, once the status has already gone out as 200
 * (decision 0010).
 */
export async function WhenReady<T>({ data, fallback = null, children }: Props<T>) {
  const settled = await Promise.race([
    data.then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    ),
    new Promise<null>((resolve) => setTimeout(resolve, WAIT_MS, null)),
  ])
  if (!settled) {
    return (
      <Suspense fallback={fallback}>
        <Later data={data}>{children}</Later>
      </Suspense>
    )
  }
  if ('error' in settled) throw settled.error
  return children(settled.value)
}
