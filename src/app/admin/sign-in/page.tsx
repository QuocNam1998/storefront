import { SignIn } from '@/views/admin/SignIn'

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams
  return <SignIn next={typeof next === 'string' ? next : '/admin'} />
}
