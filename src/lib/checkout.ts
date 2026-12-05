import { formatPrice } from '@/lib/store'

// The checkout form's rules, used by the form in the browser and again by the server before it saves an order.

export const OTHER = 'Khác'
export const PROVINCES = ['Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ', OTHER]

export type FieldName = 'name' | 'phone' | 'email' | 'street' | 'ward' | 'province' | 'otherProvince'
export type Form = Record<FieldName | 'note', string>
export type Errors = Partial<Record<FieldName, string>>

export const EMPTY: Form = { name: '', phone: '', email: '', street: '', ward: '', province: '', otherProvince: '', note: '' }

/** 0 then 9 digits, or +84 then 9 digits, ignoring spaces and dots. */
const isPhone = (v: string) => /^(0|\+84)\d{9}$/.test(v.replace(/[\s.]/g, ''))
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const required = (v: string, message: string) => (v.trim() ? undefined : message)

// In the order the fields appear, so focus goes to the first problem on the page.
const CHECKS: Record<FieldName, (f: Form) => string | undefined> = {
  name: (f) => required(f.name, 'Vui lòng nhập họ và tên.'),
  phone: (f) =>
    required(f.phone, 'Vui lòng nhập số điện thoại.') ??
    (isPhone(f.phone) ? undefined : 'Số điện thoại gồm số 0 và 9 chữ số, hoặc +84 và 9 chữ số.'),
  email: (f) => (!f.email.trim() || isEmail(f.email.trim()) ? undefined : 'Email chưa đúng, ví dụ ten@example.com.'),
  street: (f) => required(f.street, 'Vui lòng nhập số nhà, tên đường.'),
  ward: (f) => required(f.ward, 'Vui lòng nhập phường/xã.'),
  province: (f) => required(f.province, 'Vui lòng chọn tỉnh/thành phố.'),
  otherProvince: (f) => (f.province === OTHER ? required(f.otherProvince, 'Vui lòng nhập tên tỉnh/thành phố.') : undefined),
}

export function validate(f: Form): Errors {
  const errors: Errors = {}
  for (const [field, check] of Object.entries(CHECKS) as [FieldName, (f: Form) => string | undefined][]) {
    const message = check(f)
    if (message) errors[field] = message
  }
  return errors
}

/** A line that stopped an order: short of stock (R7), no longer for sale (R25), or at a new price (R29). */
export type Problem =
  | { kind: 'short'; name: string; label: string; left: number }
  | { kind: 'gone'; name: string; label: string }
  | { kind: 'price'; name: string; label: string; price: number; was: number }

export function problemText(problem: Problem): string {
  const line = `${problem.name} – ${problem.label}`
  if (problem.kind === 'short') return `${line}: chỉ còn ${problem.left}`
  if (problem.kind === 'gone') return `${line}: không còn bán`
  return `${line}: giá mới ${formatPrice(problem.price)} (trước đây ${formatPrice(problem.was)})`
}
