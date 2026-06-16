const RESET = "\x1b[0m"
const BOLD = "\x1b[1m"
const DIM = "\x1b[2m"
const GREEN = "\x1b[32m"
const YELLOW = "\x1b[33m"
const RED = "\x1b[31m"
const CYAN = "\x1b[36m"

export const shouldUseAnsi = (): boolean => process.stdout.isTTY === true

const wrap = (code: string, s: string) => shouldUseAnsi() ? `${code}${s}${RESET}` : s

export const bold = (s: string) => wrap(BOLD, s)
export const dim = (s: string) => wrap(DIM, s)
export const green = (s: string) => wrap(GREEN, s)
export const yellow = (s: string) => wrap(YELLOW, s)
export const red = (s: string) => wrap(RED, s)
export const cyan = (s: string) => wrap(CYAN, s)

export const padEnd = (s: string, len: number) => s.padEnd(len)
