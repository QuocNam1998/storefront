import StoreLayout from '@/app/(store)/layout'
import { NotFound } from '@/views/NotFound'

export { metadata, viewport } from '@/app/(store)/layout'

// An address that matches no page gets the store's not found page, rendered on the server with its header and footer.
export default function GlobalNotFound() {
  return (
    <StoreLayout>
      <NotFound />
    </StoreLayout>
  )
}
