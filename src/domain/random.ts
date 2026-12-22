/**
 * 确定性随机：同 seed + 同输入 = 同结果。
 * seed 规则见 docs/rules.md 1.2：fixed_seed trim 后非空才算“有值”。
 */

export function normalizeSeed(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null
  const trimmed = raw.trim()
  return trimmed === '' ? null : trimmed
}

/** cyrb53 风格字符串哈希，输出非负整数 */
export function hashString(str: string): number {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507)
  h1 = Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507)
  h2 = Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}

/** 用 seed 打乱数组：按 hash(seed, 原下标) 排序，确定性且保元素 */
export function seededShuffle<T>(items: readonly T[], seed: string, salt = ''): T[] {
  return items
    .map((item, index) => ({ item, key: hashString(`${salt}|${seed}|${index}`) }))
    .sort((a, b) => a.key - b.key)
    .map((entry) => entry.item)
}

/** 同分项的确定性 tiebreak 键 */
export function seededTiebreak(seed: string, key: string | number, salt = ''): number {
  return hashString(`${salt}|${seed}|${key}`)
}
