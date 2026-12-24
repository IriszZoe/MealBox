import { afterEach, describe, expect, it } from 'vitest'
import { ErrorCodes } from '@shared/errors'
import {
  MESSAGES,
  categoryLabel,
  errorText,
  langLabel,
  localizeLogSummary,
  localizeReason,
  opTypeLabel,
  sceneLabel,
  setCurrentLang,
  skinLabel,
  t,
  translate,
  wasteReasonLabel
} from '@shared/i18n'

afterEach(() => {
  setCurrentLang('zh')
})

describe('i18n 字典与本地化', () => {
  it('zh / en 的 key 集合一致且没有空值', () => {
    const zhKeys = Object.keys(MESSAGES.zh).sort()
    const enKeys = Object.keys(MESSAGES.en).sort()
    expect(enKeys).toEqual(zhKeys)
    for (const key of zhKeys as Array<keyof typeof MESSAGES.zh>) {
      expect(MESSAGES.zh[key]).not.toBe('')
      expect(MESSAGES.en[key]).not.toBe('')
    }
  })

  it('translate / t 支持参数替换与语言切换', () => {
    expect(translate('zh', 'topbar.skin', { name: '暖阳厨房' })).toBe('皮肤：暖阳厨房')
    expect(translate('en', 'topbar.skin', { name: 'Warm Kitchen' })).toBe('Skin: Warm Kitchen')
    setCurrentLang('en')
    expect(t('nav.meal')).toBe('Meal Box')
    expect(langLabel('en')).toBe('English')
    expect(skinLabel('night_diner')).toBe('Midnight Diner')
    expect(sceneLabel('早餐')).toBe('Breakfast')
    expect(categoryLabel('fruit')).toBe('Fruits')
    expect(wasteReasonLabel('过期')).toBe('Expired')
    expect(opTypeLabel('restock')).toBe('Restock')
  })

  it('每个 ErrorCode 都有本地化文案，未知 code 回退', () => {
    setCurrentLang('en')
    for (const code of Object.values(ErrorCodes)) {
      const text = errorText(code, 'fallback')
      expect(text).not.toBe('fallback')
      expect(text).not.toBe('')
    }
    expect(errorText('UNKNOWN', '原始错误')).toBe('原始错误')
    setCurrentLang('zh')
    expect(errorText(ErrorCodes.UNDO_CONFLICT, '')).toContain('库存在这之后被修改过')
  })

  it('理由与日志摘要的固定词本地化', () => {
    setCurrentLang('en')
    expect(localizeReason('库存满足')).toBe('Stock available')
    expect(localizeReason('含你偏爱的鸡胸肉')).toBe('Includes your favorite: 鸡胸肉')
    expect(localizeReason('符合“早餐”场景')).toBe('Matches scene: Breakfast')
    expect(localizeReason('临期优先，尽快吃掉')).toBe('Near expiry — eat soon')
    expect(localizeReason('你标记了喜欢香蕉')).toBe('You liked 香蕉')
    expect(localizeLogSummary('补货入库 虾仁 ×1')).toBe('Restock 虾仁 ×1')
    expect(localizeLogSummary('吃掉 香蕉')).toBe('Ate 香蕉')
    expect(localizeLogSummary('损耗 黄瓜 ×1（过期）')).toBe('Wasted 黄瓜 ×1 (Expired)')
    expect(localizeLogSummary('损耗 2 件：黄瓜、猕猴桃（过期）')).toBe(
      'Wasted 2 item(s): 黄瓜、猕猴桃 (Expired)'
    )
    setCurrentLang('zh')
    expect(localizeReason('库存满足')).toBe('库存满足')
  })
})
