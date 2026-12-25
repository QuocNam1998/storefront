export { cn } from "cn"

/** Where the shopper is now. Taken before a change is sent, so a move made meanwhile (Mua ngay) doesn't change it. */
export const currentAddress = () => window.location.pathname + window.location.search
