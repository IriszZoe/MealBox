export const APP_NAME = '开饭盲盒'
export const APP_SLOGAN = '今天吃什么，开一盒就知道。'

export const LANGS = ['zh', 'en'] as const
export type Lang = (typeof LANGS)[number]

export const ITEM_CATEGORIES = ['ingredient', 'snack', 'fruit'] as const
export type ItemCategory = (typeof ITEM_CATEGORIES)[number]

export const COMBO_TYPES = ['recipe', 'snack_pack', 'fruit_pack'] as const
export type ComboType = (typeof COMBO_TYPES)[number]

export const OP_TYPES = ['meal', 'snack', 'fruit', 'waste', 'restock'] as const
export type OpType = (typeof OP_TYPES)[number]

export const SCENES = ['早餐', '午餐', '晚餐', '追剧', '加班', '待客', '随便'] as const
export type Scene = (typeof SCENES)[number]

export const SKINS = [
  { id: 'warm_sun', name: '暖阳厨房' },
  { id: 'fresh_table', name: '清新餐桌' },
  { id: 'night_diner', name: '深夜食堂' }
] as const
export type SkinId = (typeof SKINS)[number]['id']

/** 各皮肤窗口启动底色，需与 src/renderer/src/styles.css 中 .app 的 --bg 保持一致
 * （tests/application/settings.test.ts 逐皮肤比对，防止双份维护漂移） */
export const SKIN_BACKGROUNDS: Record<SkinId, string> = {
  warm_sun: '#fff7ec',
  fresh_table: '#f4fbf1',
  night_diner: '#2b2118'
}

export const WASTE_REASONS = ['坏掉', '过期', '其他'] as const
export type WasteReason = (typeof WASTE_REASONS)[number]

export const NEAR_EXPIRY_DAYS = 3
export const MEAL_DEDUP_DAYS = 7
export const MEAL_DEDUP_FALLBACK_DAYS = 3
