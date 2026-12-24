import { LANGS, type ItemCategory, type Lang, type Scene, type SkinId, type WasteReason } from '@shared/constants'
import type { OpType } from '@shared/constants'
import type { ErrorCode } from '@shared/errors'

let currentLang: Lang = 'zh'

export function setCurrentLang(lang: Lang): void {
  currentLang = lang
}

export function getCurrentLang(): Lang {
  return currentLang
}

const zh = {
  'app.name': '开饭盲盒',
  'app.slogan': '今天吃什么，开一盒就知道。',
  'app.windowTitle': '开饭盲盒（MealBox）',
  'window.minimize': '最小化',
  'window.maximize': '最大化',
  'window.restore': '还原',
  'window.close': '关闭',
  'common.retry': '重试',
  'common.sep': '、',
  'nav.meal': '正餐盲盒',
  'nav.fruit': '水果盲盒',
  'nav.inventory': '库存管理',
  'nav.shopping': '补货清单',
  'nav.logs': '操作记录',
  'nav.stats': '统计',
  'nav.settings': '设置',
  'topbar.skin': '皮肤：{name}',
  'topbar.switchSkin': '切换皮肤',
  'topbar.undo': '撤销最近一次',
  'topbar.undoing': '撤销中…',
  'topbar.undoTitle': '撤销：{summary}',
  'topbar.noUndo': '没有可撤销的操作',
  'topbar.alertsAria': '临期与补货提醒：{total} 项，点击查看库存',
  'topbar.alertsNone': '暂无临期或补货提醒',
  'topbar.alertsPanelTitle': '临期与补货提醒',
  'topbar.viewInventory': '查看库存',
  'topbar.alertsTitle': '已过期 {expired} · 今天到期 {today} · 临期 {near} · 低库存 {low}',
  'lang.label': '语言：{name}',
  'lang.switch': '切换语言',
  'toast.undoOk': '已撤销最近一次操作，库存已恢复',
  'toast.undoFail': '撤销失败，请稍后再试',
  'toast.skinSwitched': '皮肤已切换为{name}',
  'toast.skinFail': '皮肤切换失败，请稍后再试',
  'toast.langSwitched': '已切换为中文',
  'toast.langFail': '语言切换失败，请稍后再试',

  'meal.pick': '今天吃什么',
  'meal.picking': '抽取中…',
  'meal.sceneGroup': '场景选择',
  'meal.placeholder': '选一个场景，点“今天吃什么”，开一盒就知道。',
  'meal.noCookableWithAlmost': '当前库存还没有能直接做的菜谱，看看下面的“差一点能做”。',
  'meal.noCookable': '库存里还没有可用的食材，先去库存管理录入一些吧。',
  'meal.error': '推荐失败：{error}',
  'meal.repeatFallback': '本周菜谱基本吃过了，这次可能重复。',
  'meal.exhausted': '候选都展示完了，再点一次会重新开始一轮推荐。',
  'meal.recommendCard': '推荐卡',
  'meal.calories': '约 {calories} kcal',
  'meal.steps': '查看做法',
  'meal.ingredients': '所需食材与做后余量',
  'meal.ingredientLine': '现有 {current}{unit} → 做后余 {after}{unit}',
  'meal.todayTag': '今天到期',
  'meal.nearTag': '临期',
  'meal.refresh': '换一批',
  'meal.dislike': '今天不想吃',
  'meal.confirm': '确认做菜',
  'meal.confirming': '确认中…',
  'meal.seenCount': '已看 {viewed} 道，换一批还可看 {remaining} 道。',
  'meal.confirmedToast': '已扣库存',
  'meal.confirmFail': '确认做菜失败，请稍后再试',
  'meal.eggAsk': '要不要来个餐后彩蛋？',
  'meal.eggYes': '来一个',
  'meal.eggNo': '不用了',
  'meal.eggTitle': '餐后彩蛋',
  'meal.eggCard': '彩蛋推荐',
  'meal.eggDrawing': '抽取中…',
  'meal.eggExhausted': '彩蛋都换完啦。',
  'meal.eggEmpty': '当前零食 / 水果库存还没有能凑成的彩蛋组合。',
  'meal.eggConfirm': '确认吃掉',
  'meal.eggConfirmedToast': '已扣库存，享受你的彩蛋吧',
  'meal.eggFail': '确认吃掉失败，请稍后再试',
  'meal.eggDrawFail': '彩蛋抽取失败，请稍后再试',
  'meal.eggClose': '关闭',
  'meal.almostTitle': '差一点能做',
  'meal.almostEmpty': '所有菜谱的食材都齐了，直接抽正餐吧。',
  'meal.missingItem': '缺 {name} × {qty}',
  'meal.expiredItem': '{name}已过期，请损耗',
  'meal.addMissing': '加入补货清单',
  'meal.adding': '加入中…',
  'meal.inShopping': '已在补货清单',
  'meal.addedToast': '已加入补货清单（{count} 项）',
  'meal.nothingMissing': '这道菜现在不缺料了',
  'meal.addMissingFail': '加入补货清单失败，请稍后再试',

  'fruit.draw': '抽个水果',
  'fruit.drawing': '抽取中…',
  'fruit.exhausted': '水果都展示完了，去库存页补一点吧。',
  'fruit.placeholder': '随时可抽，不强制每餐都吃水果。',
  'fruit.noCandidates': '当前没有可吃的水果（过期或缺货的不会出现），先去库存管理补货吧。',
  'fruit.card': '水果卡',
  'fruit.remainingStock': '剩余库存 {qty} {unit}',
  'fruit.refresh': '换一批',
  'fruit.confirm': '确认吃掉',
  'fruit.confirming': '确认中…',
  'fruit.waste': '损耗',
  'fruit.loading': '加载中…',
  'fruit.candidateCount': '共 {total} 个候选，换一批还可看 {remaining} 个。',
  'fruit.confirmedToast': '已扣库存，{name} 吃掉了',
  'fruit.confirmFail': '确认失败，请稍后再试',
  'fruit.pickFail': '抽取失败，请稍后再试',
  'fruit.notFound': '找不到这个水果，请刷新后重试',
  'fruit.loadFail': '加载水果信息失败，请稍后再试',

  'inv.add': '新增物品',
  'inv.filterGroup': '状态筛选',
  'inv.expiredChip': '已过期 {count}',
  'inv.todayChip': '今天到期 {count}',
  'inv.nearChip': '临期 {count}',
  'inv.lowChip': '低库存 {count}',
  'inv.searchPlaceholder': '搜索名称或场景标签',
  'inv.searchAria': '搜索库存',
  'inv.sortAria': '排序方式',
  'inv.sortExpiry': '临期优先',
  'inv.sortName': '按名称',
  'inv.sortQuantity': '按数量',
  'inv.wasteExpired': '一键损耗全部过期（{count}）',
  'inv.processing': '处理中…',
  'inv.wasteConfirm': '确定损耗全部 {count} 件已过期物品吗？',
  'inv.wasteExpiredToast': '已损耗 {count} 件过期物品',
  'inv.noExpired': '没有已过期的库存',
  'inv.wasteExpiredFail': '批量损耗失败，请稍后再试',
  'inv.loading': '加载中…',
  'inv.emptyFiltered': '没有符合筛选 / 搜索条件的物品。',
  'inv.emptyCategory': '该分类下还没有物品，点“新增物品”录入。',
  'inv.colName': '物品',
  'inv.colQty': '数量',
  'inv.colExpiry': '过期日',
  'inv.colMin': '最低库存',
  'inv.colStatus': '状态',
  'inv.colFavorite': '偏爱',
  'inv.colActions': '操作',
  'inv.statusExpired': '已过期',
  'inv.statusToday': '今天到期',
  'inv.statusNear': '临期',
  'inv.statusLow': '低库存',
  'inv.statusNormal': '正常',
  'inv.favAdd': '标记偏爱',
  'inv.favRemove': '取消偏爱',
  'inv.edit': '编辑',
  'inv.waste': '损耗',
  'inv.loadFail': '库存加载失败，请稍后再试',
  'inv.actionFail': '操作失败，请稍后再试',
  'inv.favOnToast': '已标记偏爱 {name}',
  'inv.favOffToast': '已取消偏爱 {name}',
  'inv.formAria': '物品表单',
  'inv.formAddTitle': '新增物品',
  'inv.formEditTitle': '编辑 {name}',
  'inv.fieldName': '名称',
  'inv.fieldCategory': '分类',
  'inv.fieldScenes': '场景标签',
  'inv.fieldIcon': '图标',
  'inv.fieldUnit': '单位',
  'inv.fieldCalories': '卡路里/单位',
  'inv.fieldQty': '数量',
  'inv.fieldExpiry': '过期日',
  'inv.fieldMin': '最低库存',
  'inv.placeholderIcon': 'emoji，可选',
  'inv.placeholderUnit': '个 / 份 / 盒，可选',
  'inv.save': '保存',
  'inv.saving': '保存中…',
  'inv.cancel': '取消',
  'inv.savedAdd': '已新增物品',
  'inv.savedEdit': '已保存修改',
  'inv.saveFail': '保存失败，请稍后再试',

  'shop.pendingTab': '待补货（{count}）',
  'shop.doneTab': '已完成（{count}）',
  'shop.loading': '加载中…',
  'shop.emptyPending': '没有待补货的物品。',
  'shop.emptyDone': '还没有已完成的补货记录。',
  'shop.suggested': '建议 {qty} {unit}',
  'shop.source': '来源：{source}',
  'shop.reasonMissing': '缺料',
  'shop.reasonLow': '低库存',
  'shop.doneTag': '已完成',
  'shop.restock': '已买到，入库（+{qty}）',
  'shop.cancel': '取消',
  'shop.cancelConfirm': '确定取消这条补货建议（{name}）吗？',
  'shop.restockToast': '已入库 {name} +{qty}',
  'shop.restockFail': '入库失败，请稍后再试',
  'shop.cancelToast': '已取消待补货 {name}',
  'shop.cancelFail': '取消失败，请稍后再试',
  'shop.loadFail': '补货清单加载失败，请稍后再试',

  'logs.filterAll': '全部',
  'logs.onlyUndoable': '只看可撤销',
  'logs.loading': '加载中…',
  'logs.loadFail': '操作记录加载失败，请稍后再试',
  'logs.empty': '还没有任何操作记录。',
  'logs.emptyFiltered': '没有符合筛选条件的记录。',
  'logs.itemLine': '{name}：{before} → {after}',
  'logs.note': '备注：{note}',
  'logs.statusUndone': '已撤销',
  'logs.statusUndoable': '可撤销',
  'logs.statusNotUndoable': '不可撤销',
  'logs.detail': '详情',
  'logs.collapse': '收起',
  'logs.sceneTag': '场景：{scene}',
  'logs.reasonTag': '原因：{reason}',
  'logs.seedTag': 'seed：{seed}',
  'logs.caloriesTag': '约 {calories} kcal',

  'settings.skinTitle': '餐桌皮肤',
  'settings.advancedTitle': '演示与复现（固定种子 / 重置演示数据）',
  'settings.seedTitle': '固定随机种子',
  'settings.seedHelp': '留空则每次抽取随机并记录 seed；填后同输入同结果，方便演示复现。',
  'settings.seedPlaceholder': '例如 demo-1',
  'settings.save': '保存',
  'settings.saving': '保存中…',
  'settings.lastSeed': '上次抽取 seed：',
  'settings.fill': '填入',
  'settings.copy': '复制',
  'settings.copyOk': '已复制上次抽取的 seed',
  'settings.copyFail': '复制失败，请稍后再试',
  'settings.seedSaved': '已保存固定种子，同输入同结果',
  'settings.seedCleared': '已清除固定种子，每次抽取随机',
  'settings.saveFail': '保存失败，请稍后再试',
  'settings.demoTitle': '演示数据',
  'settings.demoHelp': '清空当前数据并重新导入演示数据（操作记录不可恢复）。',
  'settings.demoReset': '重新导入演示数据',
  'settings.resetting': '重置中…',
  'settings.demoConfirm': '确定要清空当前数据并重新导入演示数据吗？此操作不可撤销。',
  'settings.demoDone': '已重新导入演示数据',
  'settings.resetFail': '重置失败，请稍后再试',
  'settings.aboutTitle': '关于',
  'settings.aboutLine': '版本：{version}；数据库：{dbPath}',
  'settings.checkLine': '检查命令：npm run lint / npm run typecheck / npm test / npm run test:e2e',
  'settings.loadFail': '设置加载失败，请稍后再试',
  'settings.skinSwitched': '皮肤已切换为{name}',
  'settings.skinFail': '皮肤切换失败，请稍后再试',

  'stats.rangeGroup': '统计时间范围',
  'stats.range': '近 {days} 天',
  'stats.loading': '加载中…',
  'stats.loadFail': '统计数据加载失败，请稍后再试',
  'stats.overview': '统计概览',
  'stats.meal': '正餐',
  'stats.snack': '餐后彩蛋',
  'stats.fruit': '水果',
  'stats.waste': '损耗',
  'stats.restock': '补货入库',
  'stats.avgCalories': '日均卡路里 kcal',
  'stats.topCombos': '最常做的菜 Top 5',
  'stats.topItems': '消耗最多的食材 Top 5',
  'stats.topCombosAria': '最常做的菜',
  'stats.topItemsAria': '消耗最多的食材',
  'stats.noMeals': '该时间范围内还没有正餐记录。',
  'stats.noConsumed': '该时间范围内还没有消耗记录。',
  'stats.wasteSection': '损耗与场景',
  'stats.noWaste': '该时间范围内没有损耗记录。',
  'stats.wasteLine': '损耗 {count} 次，总量 {qty}',
  'stats.scenes': '场景分布',
  'stats.noScenes': '还没有带场景的正餐记录。',
  'stats.dailyTitle': '每日卡路里（最近 {days} 天）',
  'stats.dailySection': '每日卡路里趋势',
  'stats.chartAria': '每日卡路里折线图',
  'stats.chartPoint': '{date}：{calories} kcal',
  'stats.totalLine': '合计 {total} kcal，日均 {avg} kcal（按 {days} 天平均）',

  'waste.dialog': '损耗弹窗',
  'waste.title': '损耗 {icon} {name}',
  'waste.current': '当前库存 {qty} {unit}',
  'waste.expiredHint': '，已过期只能损耗',
  'waste.qty': '数量',
  'waste.reason': '原因',
  'waste.note': '备注',
  'waste.notePlaceholder': '可选',
  'waste.confirm': '确认损耗',
  'waste.processing': '处理中…',
  'waste.cancel': '取消',
  'waste.invalidQty': '损耗数量必须是正数',
  'waste.doneToast': '已损耗 {name} ×{qty}',
  'waste.fail': '损耗失败，请稍后再试',

  'error.EXPIRED_ITEM': '这个物品已经过期了，请先到库存页做损耗处理',
  'error.NO_UNDOABLE': '没有可撤销的操作',
  'error.INSUFFICIENT_STOCK': '库存不足，无法完成操作',
  'error.ITEM_NOT_FOUND': '找不到这个物品',
  'error.COMBO_NOT_FOUND': '找不到这个组合',
  'error.INVALID_CATEGORY': '物品分类不正确',
  'error.INVALID_QUANTITY': '数量不正确',
  'error.INVALID_ARGUMENT': '参数不正确',
  'error.UNDO_CONFLICT': '库存在这之后被修改过，无法撤销该操作',
  'error.SHOPPING_NOT_FOUND': '这条待补货记录不存在或已经处理过了',
  'error.GENERIC': '操作失败，请稍后再试'
} as const

export type TranslationKey = keyof typeof zh

const en: Record<TranslationKey, string> = {
  'app.name': 'MealBox',
  'app.slogan': 'Open a box and decide what to eat today.',
  'app.windowTitle': 'MealBox',
  'window.minimize': 'Minimize',
  'window.maximize': 'Maximize',
  'window.restore': 'Restore',
  'window.close': 'Close',
  'common.retry': 'Retry',
  'common.sep': ', ',
  'nav.meal': 'Meal Box',
  'nav.fruit': 'Fruit Box',
  'nav.inventory': 'Inventory',
  'nav.shopping': 'Shopping',
  'nav.logs': 'Logs',
  'nav.stats': 'Stats',
  'nav.settings': 'Settings',
  'topbar.skin': 'Skin: {name}',
  'topbar.switchSkin': 'Switch skin',
  'topbar.undo': 'Undo last',
  'topbar.undoing': 'Undoing…',
  'topbar.undoTitle': 'Undo: {summary}',
  'topbar.noUndo': 'Nothing to undo',
  'topbar.alertsAria': 'Expiry & restock alerts: {total}, click to view inventory',
  'topbar.alertsNone': 'No expiry or restock alerts',
  'topbar.alertsPanelTitle': 'Expiry & restock alerts',
  'topbar.viewInventory': 'Open inventory',
  'topbar.alertsTitle': 'Expired {expired} · Due today {today} · Near {near} · Low stock {low}',
  'lang.label': 'Language: {name}',
  'lang.switch': 'Switch language',
  'toast.undoOk': 'Last action undone; inventory restored',
  'toast.undoFail': 'Undo failed, please try again later',
  'toast.skinSwitched': 'Skin switched to {name}',
  'toast.skinFail': 'Failed to switch skin, please try again later',
  'toast.langSwitched': 'Language switched to English',
  'toast.langFail': 'Failed to switch language, please try again later',

  'meal.pick': 'What to eat',
  'meal.picking': 'Drawing…',
  'meal.sceneGroup': 'Scene selection',
  'meal.placeholder': 'Pick a scene and tap "What to eat".',
  'meal.noCookableWithAlmost': 'No recipe can be cooked yet — check "Almost ready" below.',
  'meal.noCookable': 'No ingredients available; add some in Inventory first.',
  'meal.error': 'Recommendation failed: {error}',
  'meal.repeatFallback': 'Most recipes were eaten this week; this may repeat.',
  'meal.exhausted': 'No more candidates; click again to start a new round.',
  'meal.recommendCard': 'Recommendation',
  'meal.calories': 'About {calories} kcal',
  'meal.steps': 'View steps',
  'meal.ingredients': 'Ingredients & remaining stock',
  'meal.ingredientLine': 'Now {current}{unit} → remaining {after}{unit}',
  'meal.todayTag': 'Due today',
  'meal.nearTag': 'Near expiry',
  'meal.refresh': 'Shuffle',
  'meal.dislike': 'Not today',
  'meal.confirm': 'Cook it',
  'meal.confirming': 'Confirming…',
  'meal.seenCount': 'Viewed {viewed}; {remaining} more available after shuffle.',
  'meal.confirmedToast': 'Stock deducted',
  'meal.confirmFail': 'Failed to confirm cooking, please try again later',
  'meal.eggAsk': 'Want an after-meal treat?',
  'meal.eggYes': 'Yes',
  'meal.eggNo': 'No thanks',
  'meal.eggTitle': 'After-meal treat',
  'meal.eggCard': 'Treat recommendation',
  'meal.eggDrawing': 'Drawing…',
  'meal.eggExhausted': 'No more treats to show.',
  'meal.eggEmpty': 'No snack/fruit combo available for a treat.',
  'meal.eggConfirm': 'Eat it',
  'meal.eggConfirmedToast': 'Stock deducted, enjoy your treat!',
  'meal.eggFail': 'Failed to confirm, please try again later',
  'meal.eggDrawFail': 'Failed to draw a treat, please try again later',
  'meal.eggClose': 'Close',
  'meal.almostTitle': 'Almost ready',
  'meal.almostEmpty': 'All recipes are ready; draw a meal now.',
  'meal.missingItem': 'Missing {name} × {qty}',
  'meal.expiredItem': '{name} expired — please waste it',
  'meal.addMissing': 'Add to shopping',
  'meal.adding': 'Adding…',
  'meal.inShopping': 'In shopping list',
  'meal.addedToast': 'Added {count} item(s) to shopping list',
  'meal.nothingMissing': 'Nothing missing for this recipe now',
  'meal.addMissingFail': 'Failed to add to shopping list, please try again later',

  'fruit.draw': 'Draw a fruit',
  'fruit.drawing': 'Drawing…',
  'fruit.exhausted': 'All fruits shown; restock in Inventory.',
  'fruit.placeholder': 'Draw anytime; fruit is optional.',
  'fruit.noCandidates': 'No available fruit right now (expired or out of stock are hidden).',
  'fruit.card': 'Fruit card',
  'fruit.remainingStock': 'In stock {qty} {unit}',
  'fruit.refresh': 'Shuffle',
  'fruit.confirm': 'Eat it',
  'fruit.confirming': 'Confirming…',
  'fruit.waste': 'Waste',
  'fruit.loading': 'Loading…',
  'fruit.candidateCount': '{total} candidates; {remaining} more after shuffle.',
  'fruit.confirmedToast': 'Stock deducted; {name} eaten',
  'fruit.confirmFail': 'Confirmation failed, please try again later',
  'fruit.pickFail': 'Failed to draw, please try again later',
  'fruit.notFound': 'Fruit not found; please refresh and retry',
  'fruit.loadFail': 'Failed to load fruit info, please try again later',

  'inv.add': 'Add item',
  'inv.filterGroup': 'Filter by status',
  'inv.expiredChip': 'Expired {count}',
  'inv.todayChip': 'Due today {count}',
  'inv.nearChip': 'Near expiry {count}',
  'inv.lowChip': 'Low stock {count}',
  'inv.searchPlaceholder': 'Search name or scene tag',
  'inv.searchAria': 'Search inventory',
  'inv.sortAria': 'Sort by',
  'inv.sortExpiry': 'Expiry first',
  'inv.sortName': 'By name',
  'inv.sortQuantity': 'By quantity',
  'inv.wasteExpired': 'Waste all expired ({count})',
  'inv.processing': 'Processing…',
  'inv.wasteConfirm': 'Waste all {count} expired item(s)?',
  'inv.wasteExpiredToast': 'Wasted {count} expired item(s)',
  'inv.noExpired': 'No expired stock',
  'inv.wasteExpiredFail': 'Batch waste failed, please try again later',
  'inv.loading': 'Loading…',
  'inv.emptyFiltered': 'No items match the current filter/search.',
  'inv.emptyCategory': 'No items in this category; click "Add item".',
  'inv.colName': 'Item',
  'inv.colQty': 'Qty',
  'inv.colExpiry': 'Expiry',
  'inv.colMin': 'Min stock',
  'inv.colStatus': 'Status',
  'inv.colFavorite': 'Favorite',
  'inv.colActions': 'Actions',
  'inv.statusExpired': 'Expired',
  'inv.statusToday': 'Due today',
  'inv.statusNear': 'Near expiry',
  'inv.statusLow': 'Low stock',
  'inv.statusNormal': 'OK',
  'inv.favAdd': 'Mark favorite',
  'inv.favRemove': 'Unmark favorite',
  'inv.edit': 'Edit',
  'inv.waste': 'Waste',
  'inv.loadFail': 'Failed to load inventory, please try again later',
  'inv.actionFail': 'Action failed, please try again later',
  'inv.favOnToast': 'Marked {name} as favorite',
  'inv.favOffToast': 'Removed {name} from favorites',
  'inv.formAria': 'Item form',
  'inv.formAddTitle': 'Add item',
  'inv.formEditTitle': 'Edit {name}',
  'inv.fieldName': 'Name',
  'inv.fieldCategory': 'Category',
  'inv.fieldScenes': 'Scene tags',
  'inv.fieldIcon': 'Icon',
  'inv.fieldUnit': 'Unit',
  'inv.fieldCalories': 'Calories/unit',
  'inv.fieldQty': 'Quantity',
  'inv.fieldExpiry': 'Expiry date',
  'inv.fieldMin': 'Min stock',
  'inv.placeholderIcon': 'emoji, optional',
  'inv.placeholderUnit': 'pcs / serving / pack, optional',
  'inv.save': 'Save',
  'inv.saving': 'Saving…',
  'inv.cancel': 'Cancel',
  'inv.savedAdd': 'Item added',
  'inv.savedEdit': 'Changes saved',
  'inv.saveFail': 'Save failed, please try again later',

  'shop.pendingTab': 'To buy ({count})',
  'shop.doneTab': 'Done ({count})',
  'shop.loading': 'Loading…',
  'shop.emptyPending': 'Nothing to buy.',
  'shop.emptyDone': 'No completed shopping items yet.',
  'shop.suggested': 'Suggested {qty} {unit}',
  'shop.source': 'Source: {source}',
  'shop.reasonMissing': 'Missing',
  'shop.reasonLow': 'Low stock',
  'shop.doneTag': 'Done',
  'shop.restock': 'Bought — restock (+{qty})',
  'shop.cancel': 'Cancel',
  'shop.cancelConfirm': 'Cancel this shopping item ({name})?',
  'shop.restockToast': 'Restocked {name} +{qty}',
  'shop.restockFail': 'Restock failed, please try again later',
  'shop.cancelToast': 'Cancelled shopping item {name}',
  'shop.cancelFail': 'Cancel failed, please try again later',
  'shop.loadFail': 'Failed to load shopping list, please try again later',

  'logs.filterAll': 'All',
  'logs.onlyUndoable': 'Only undoable',
  'logs.loading': 'Loading…',
  'logs.loadFail': 'Failed to load logs, please try again later',
  'logs.empty': 'No operation logs yet.',
  'logs.emptyFiltered': 'No logs match the current filter.',
  'logs.itemLine': '{name}: {before} → {after}',
  'logs.note': 'Note: {note}',
  'logs.statusUndone': 'Undone',
  'logs.statusUndoable': 'Undoable',
  'logs.statusNotUndoable': 'Not undoable',
  'logs.detail': 'Details',
  'logs.collapse': 'Hide',
  'logs.sceneTag': 'Scene: {scene}',
  'logs.reasonTag': 'Reason: {reason}',
  'logs.seedTag': 'seed: {seed}',
  'logs.caloriesTag': 'About {calories} kcal',

  'settings.skinTitle': 'Table skin',
  'settings.advancedTitle': 'Demo & reproducibility (fixed seed / reset data)',
  'settings.seedTitle': 'Fixed random seed',
  'settings.seedHelp': 'Leave empty for random draws (seed recorded); set a value for reproducible results.',
  'settings.seedPlaceholder': 'e.g. demo-1',
  'settings.save': 'Save',
  'settings.saving': 'Saving…',
  'settings.lastSeed': 'Last seed: ',
  'settings.fill': 'Use',
  'settings.copy': 'Copy',
  'settings.copyOk': 'Last seed copied',
  'settings.copyFail': 'Copy failed, please try again later',
  'settings.seedSaved': 'Fixed seed saved; same input yields same result',
  'settings.seedCleared': 'Fixed seed cleared; draws are random',
  'settings.saveFail': 'Save failed, please try again later',
  'settings.demoTitle': 'Demo data',
  'settings.demoHelp': 'Clear current data and re-import demo data (logs cannot be recovered).',
  'settings.demoReset': 'Re-import demo data',
  'settings.resetting': 'Resetting…',
  'settings.demoConfirm': 'Clear all current data and re-import demo data? This cannot be undone.',
  'settings.demoDone': 'Demo data re-imported',
  'settings.resetFail': 'Reset failed, please try again later',
  'settings.aboutTitle': 'About',
  'settings.aboutLine': 'Version: {version}; Database: {dbPath}',
  'settings.checkLine': 'Check commands: npm run lint / npm run typecheck / npm test / npm run test:e2e',
  'settings.loadFail': 'Failed to load settings, please try again later',
  'settings.skinSwitched': 'Skin switched to {name}',
  'settings.skinFail': 'Failed to switch skin, please try again later',

  'stats.rangeGroup': 'Stats range',
  'stats.range': 'Last {days} days',
  'stats.loading': 'Loading…',
  'stats.loadFail': 'Failed to load stats, please try again later',
  'stats.overview': 'Overview',
  'stats.meal': 'Meals',
  'stats.snack': 'Treats',
  'stats.fruit': 'Fruit',
  'stats.waste': 'Wasted',
  'stats.restock': 'Restocked',
  'stats.avgCalories': 'Avg kcal/day',
  'stats.topCombos': 'Top 5 recipes',
  'stats.topItems': 'Top 5 consumed items',
  'stats.topCombosAria': 'Top recipes',
  'stats.topItemsAria': 'Top consumed items',
  'stats.noMeals': 'No meal records in this range.',
  'stats.noConsumed': 'No consumption records in this range.',
  'stats.wasteSection': 'Waste & scenes',
  'stats.noWaste': 'No waste records in this range.',
  'stats.wasteLine': 'Wasted {count} time(s), total {qty}',
  'stats.scenes': 'Scene distribution',
  'stats.noScenes': 'No meal records with a scene yet.',
  'stats.dailyTitle': 'Daily calories (last {days} days)',
  'stats.dailySection': 'Daily calories trend',
  'stats.chartAria': 'Daily calories chart',
  'stats.chartPoint': '{date}: {calories} kcal',
  'stats.totalLine': 'Total {total} kcal, average {avg} kcal/day (over {days} days)',

  'waste.dialog': 'Waste dialog',
  'waste.title': 'Waste {icon} {name}',
  'waste.current': 'Current stock {qty} {unit}',
  'waste.expiredHint': ' — expired, can only be wasted',
  'waste.qty': 'Quantity',
  'waste.reason': 'Reason',
  'waste.note': 'Note',
  'waste.notePlaceholder': 'Optional',
  'waste.confirm': 'Confirm waste',
  'waste.processing': 'Processing…',
  'waste.cancel': 'Cancel',
  'waste.invalidQty': 'Waste quantity must be positive',
  'waste.doneToast': 'Wasted {name} ×{qty}',
  'waste.fail': 'Waste failed, please try again later',

  'error.EXPIRED_ITEM': 'This item has expired; waste it from Inventory first',
  'error.NO_UNDOABLE': 'Nothing to undo',
  'error.INSUFFICIENT_STOCK': 'Not enough stock to complete this action',
  'error.ITEM_NOT_FOUND': 'Item not found',
  'error.COMBO_NOT_FOUND': 'Combo not found',
  'error.INVALID_CATEGORY': 'Invalid item category',
  'error.INVALID_QUANTITY': 'Invalid quantity',
  'error.INVALID_ARGUMENT': 'Invalid argument',
  'error.UNDO_CONFLICT': 'Stock changed after this action; cannot undo',
  'error.SHOPPING_NOT_FOUND': 'This pending shopping item no longer exists or was already handled',
  'error.GENERIC': 'Action failed, please try again later'
}

export const MESSAGES: Record<Lang, Record<TranslationKey, string>> = { zh, en }

const SCENE_LABELS: Record<Lang, Record<Scene, string>> = {
  zh: { 追剧: '追剧', 加班: '加班', 早餐: '早餐', 午餐: '午餐', 晚餐: '晚餐', 待客: '待客', 随便: '随便' },
  en: { 追剧: 'Binge', 加班: 'Overtime', 早餐: 'Breakfast', 午餐: 'Lunch', 晚餐: 'Dinner', 待客: 'Guests', 随便: 'Anything' }
}

const SKIN_LABELS: Record<Lang, Record<SkinId, string>> = {
  zh: { warm_sun: '暖阳厨房', fresh_table: '清新餐桌', night_diner: '深夜食堂' },
  en: { warm_sun: 'Warm Kitchen', fresh_table: 'Fresh Table', night_diner: 'Midnight Diner' }
}

const CATEGORY_LABELS: Record<Lang, Record<ItemCategory, string>> = {
  zh: { ingredient: '食材', snack: '零食', fruit: '水果' },
  en: { ingredient: 'Ingredients', snack: 'Snacks', fruit: 'Fruits' }
}

const WASTE_REASON_LABELS: Record<Lang, Record<WasteReason, string>> = {
  zh: { 坏掉: '坏掉', 过期: '过期', 其他: '其他' },
  en: { 坏掉: 'Spoiled', 过期: 'Expired', 其他: 'Other' }
}

const OP_TYPE_LABELS: Record<Lang, Record<OpType, string>> = {
  zh: { meal: '正餐', snack: '彩蛋', fruit: '水果', waste: '损耗', restock: '补货入库' },
  en: { meal: 'Meal', snack: 'Treat', fruit: 'Fruit', waste: 'Waste', restock: 'Restock' }
}

export const LANG_LABELS: Record<Lang, string> = { zh: '中文', en: 'English' }

const ERROR_KEYS: Record<ErrorCode, TranslationKey> = {
  EXPIRED_ITEM: 'error.EXPIRED_ITEM',
  NO_UNDOABLE: 'error.NO_UNDOABLE',
  INSUFFICIENT_STOCK: 'error.INSUFFICIENT_STOCK',
  ITEM_NOT_FOUND: 'error.ITEM_NOT_FOUND',
  COMBO_NOT_FOUND: 'error.COMBO_NOT_FOUND',
  INVALID_CATEGORY: 'error.INVALID_CATEGORY',
  INVALID_QUANTITY: 'error.INVALID_QUANTITY',
  INVALID_ARGUMENT: 'error.INVALID_ARGUMENT',
  UNDO_CONFLICT: 'error.UNDO_CONFLICT',
  SHOPPING_NOT_FOUND: 'error.SHOPPING_NOT_FOUND'
}

export function translate(
  lang: Lang,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  let text: string = lang === 'en' ? en[key] : zh[key]
  if (text === undefined) text = zh[key] ?? key
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      text = text.split(`{${name}}`).join(String(value))
    }
  }
  return text
}

/** 组件与事件回调里使用：读取当前语言（截图 / 切换语言时由 App 更新） */
export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  return translate(currentLang, key, params)
}

export function errorText(code: string, fallback: string): string {
  const key = ERROR_KEYS[code as ErrorCode]
  return key ? t(key) : fallback || t('error.GENERIC')
}

export function sceneLabel(scene: Scene): string {
  return SCENE_LABELS[currentLang][scene] ?? scene
}

export function skinLabel(id: SkinId): string {
  return SKIN_LABELS[currentLang][id] ?? id
}

export function categoryLabel(category: ItemCategory): string {
  return CATEGORY_LABELS[currentLang][category] ?? category
}

export function wasteReasonLabel(reason: WasteReason): string {
  return WASTE_REASON_LABELS[currentLang][reason] ?? reason
}

export function opTypeLabel(opType: OpType): string {
  return OP_TYPE_LABELS[currentLang][opType] ?? opType
}

export function langLabel(lang: Lang): string {
  return LANG_LABELS[lang] ?? lang
}

/** 翻译后端返回的固定理由模板；菜谱名 / 食材名等内容保持原文 */
export function localizeReason(reason: string): string {
  if (currentLang === 'zh') return reason
  const exact: Record<string, string> = {
    库存满足: 'Stock available',
    '7 天内没重复': 'Not repeated in 7 days',
    '最近 3 天没重复': 'Not repeated in last 3 days',
    '本周已吃过，按库存重新推荐': 'Eaten this week — re-recommended by stock',
    '临期优先，尽快吃掉': 'Near expiry — eat soon',
    随机抽取: 'Random pick',
    '今天到期，尽快使用': 'Expires today — use soon'
  }
  if (exact[reason] !== undefined) return exact[reason]
  let match = /^含临期食材：(.+)$/.exec(reason)
  if (match) return `Includes near-expiry: ${match[1]}`
  match = /^含你偏爱的(.+)$/.exec(reason)
  if (match) return `Includes your favorite: ${match[1]}`
  match = /^符合“(.+)”场景$/.exec(reason)
  if (match) {
    const scene = match[1] as Scene
    return `Matches scene: ${sceneLabel(scene)}`
  }
  match = /^你标记了喜欢(.+)$/.exec(reason)
  if (match) return `You liked ${match[1]}`
  match = /^(.+)已过期，请损耗$/.exec(reason)
  if (match) return `${match[1]} expired — please waste it`
  return reason
}

/** 日志摘要的界面固定词本地化（物品 / 菜谱名保持原文） */
export function localizeLogSummary(summary: string): string {
  if (currentLang === 'zh') return summary
  let match = /^补货入库 (.+) ×(.+)$/.exec(summary)
  if (match) return `Restock ${match[1]} ×${match[2]}`
  match = /^吃掉 (.+)$/.exec(summary)
  if (match) return `Ate ${match[1]}`
  match = /^损耗 (.+) ×(.+?)(?:（(坏掉|过期|其他)）)?$/.exec(summary)
  if (match) {
    const reason = match[3]
      ? ` (${WASTE_REASON_LABELS.en[match[3] as WasteReason] ?? match[3]})`
      : ''
    return `Wasted ${match[1]} ×${match[2]}${reason}`
  }
  match = /^损耗 (\d+) 件：(.+?)(?:（(坏掉|过期|其他)）)?$/.exec(summary)
  if (match) {
    const reason = match[3]
      ? ` (${WASTE_REASON_LABELS.en[match[3] as WasteReason] ?? match[3]})`
      : ''
    return `Wasted ${match[1]} item(s): ${match[2]}${reason}`
  }
  return summary
}

export function isSupportedLang(value: string): value is Lang {
  return LANGS.includes(value as Lang)
}
