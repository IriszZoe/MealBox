-- 开饭盲盒演示数据（v0.2）
-- 约定：时间戳统一 ISO 8601 UTC（Z 结尾）；expire_date 为 date-only，按本地日期比较。
-- 演示场景预埋：
--   - 临期：鸡胸肉、番茄、青菜、豆腐、酸奶、牛奶、蓝莓等（今天 ~ 今天+3 天）
--   - 已过期：黄瓜（id 15）、猕猴桃（id 34）——用于演示过期食材不可推荐、过期水果不被抽取，只能损耗
--   - 缺货 / 缺料：虾仁（id 10）、草莓（id 32）库存为 0——用于演示“差一点能做”与补货
--   - 低库存：土豆（id 5，quantity 1 < min 2）——用于演示库存页“低库存”标签
PRAGMA foreign_keys = ON;

DELETE FROM operation_logs;
DELETE FROM shopping_list;
DELETE FROM favorite_items;
DELETE FROM combo_items;
DELETE FROM combos;
DELETE FROM inventory;
DELETE FROM items;
DELETE FROM settings;
DELETE FROM sqlite_sequence WHERE name IN ('items', 'inventory', 'combos', 'shopping_list', 'operation_logs');

INSERT INTO settings (key, value) VALUES
  ('skin', 'warm_sun'),
  ('fixed_seed', ''),
  ('last_scene', '随便');

INSERT INTO items (id, name, category, unit, icon, calories_per_unit, scene_tags, created_at) VALUES
  (1, '鸡胸肉', 'ingredient', '份', '🍗', 200, '["加班","待客"]', '2026-01-01T00:00:00.000Z'),
  (2, '鸡蛋', 'ingredient', '个', '🥚', 70, '["早餐","加班","待客"]', '2026-01-01T00:00:00.000Z'),
  (3, '番茄', 'ingredient', '个', '🍅', 30, '["随便","待客"]', '2026-01-01T00:00:00.000Z'),
  (4, '青椒', 'ingredient', '个', '🫑', 20, '["随便"]', '2026-01-01T00:00:00.000Z'),
  (5, '土豆', 'ingredient', '个', '🥔', 80, '["随便"]', '2026-01-01T00:00:00.000Z'),
  (6, '米饭', 'ingredient', '碗', '🍚', 200, '["随便","加班"]', '2026-01-01T00:00:00.000Z'),
  (7, '面条', 'ingredient', '份', '🍜', 280, '["加班","待客"]', '2026-01-01T00:00:00.000Z'),
  (8, '青菜', 'ingredient', '份', '🥬', 25, '["随便"]', '2026-01-01T00:00:00.000Z'),
  (9, '豆腐', 'ingredient', '块', '🧈', 80, '["随便","加班"]', '2026-01-01T00:00:00.000Z'),
  (10, '虾仁', 'ingredient', '份', '🍤', 90, '["待客"]', '2026-01-01T00:00:00.000Z'),
  (11, '牛肉', 'ingredient', '份', '🥩', 250, '["待客","加班"]', '2026-01-01T00:00:00.000Z'),
  (12, '洋葱', 'ingredient', '个', '🧅', 40, '["随便"]', '2026-01-01T00:00:00.000Z'),
  (13, '胡萝卜', 'ingredient', '根', '🥕', 35, '["随便","早餐"]', '2026-01-01T00:00:00.000Z'),
  (14, '香菇', 'ingredient', '朵', '🍄', 15, '["随便"]', '2026-01-01T00:00:00.000Z'),
  (15, '黄瓜', 'ingredient', '根', '🥒', 20, '["加班"]', '2026-01-01T00:00:00.000Z'),
  (16, '芝士', 'ingredient', '片', '🧀', 60, '["早餐"]', '2026-01-01T00:00:00.000Z'),
  (17, '火腿', 'ingredient', '片', '🥓', 50, '["早餐"]', '2026-01-01T00:00:00.000Z'),
  (18, '玉米', 'ingredient', '根', '🌽', 90, '["随便","早餐"]', '2026-01-01T00:00:00.000Z'),
  (19, '薯片', 'snack', '包', '🥔', 150, '["追剧"]', '2026-01-01T00:00:00.000Z'),
  (20, '巧克力', 'snack', '块', '🍫', 200, '["追剧"]', '2026-01-01T00:00:00.000Z'),
  (21, '饼干', 'snack', '包', '🍪', 120, '["追剧","加班"]', '2026-01-01T00:00:00.000Z'),
  (22, '酸奶', 'snack', '杯', '🥛', 100, '["早餐"]', '2026-01-01T00:00:00.000Z'),
  (23, '坚果', 'snack', '包', '🥜', 180, '["加班"]', '2026-01-01T00:00:00.000Z'),
  (24, '泡椒凤爪', 'snack', '包', '🍗', 90, '["追剧"]', '2026-01-01T00:00:00.000Z'),
  (25, '海苔', 'snack', '包', '🍙', 30, '["追剧"]', '2026-01-01T00:00:00.000Z'),
  (26, '爆米花', 'snack', '包', '🍿', 130, '["追剧"]', '2026-01-01T00:00:00.000Z'),
  (27, '牛奶', 'snack', '盒', '🥛', 120, '["早餐"]', '2026-01-01T00:00:00.000Z'),
  (28, '果冻', 'snack', '个', '🍮', 60, '["追剧"]', '2026-01-01T00:00:00.000Z'),
  (29, '苹果', 'fruit', '个', '🍎', 80, '["随便"]', '2026-01-01T00:00:00.000Z'),
  (30, '香蕉', 'fruit', '根', '🍌', 90, '["随便","早餐"]', '2026-01-01T00:00:00.000Z'),
  (31, '橙子', 'fruit', '个', '🍊', 60, '["随便"]', '2026-01-01T00:00:00.000Z'),
  (32, '草莓', 'fruit', '份', '🍓', 35, '["待客"]', '2026-01-01T00:00:00.000Z'),
  (33, '蓝莓', 'fruit', '盒', '🫐', 50, '["待客","早餐"]', '2026-01-01T00:00:00.000Z'),
  (34, '猕猴桃', 'fruit', '个', '🥝', 55, '["随便"]', '2026-01-01T00:00:00.000Z');

INSERT INTO inventory (item_id, quantity, expire_date, min_quantity, updated_at) VALUES
  (1, 2, date('now', 'localtime', '+2 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (2, 6, date('now', 'localtime', '+6 days'), 3, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (3, 3, date('now', 'localtime', '+1 days'), 2, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (4, 2, date('now', 'localtime', '+4 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (5, 1, date('now', 'localtime', '+20 days'), 2, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (6, 2, NULL, 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (7, 1, date('now', 'localtime', '+180 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (8, 1, date('now', 'localtime', '+1 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (9, 1, date('now', 'localtime', '+2 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (10, 0, date('now', 'localtime', '+3 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (11, 1, date('now', 'localtime', '+3 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (12, 2, NULL, 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (13, 2, date('now', 'localtime', '+10 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (14, 3, date('now', 'localtime', '+2 days'), 2, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (15, 1, date('now', 'localtime', '-1 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (16, 4, date('now', 'localtime', '+15 days'), 2, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (17, 3, date('now', 'localtime', '+5 days'), 2, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (18, 1, date('now', 'localtime', '+7 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (19, 2, date('now', 'localtime', '+30 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (20, 1, date('now', 'localtime', '+45 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (21, 2, date('now', 'localtime', '+20 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (22, 2, date('now', 'localtime', '+1 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (23, 1, date('now', 'localtime', '+60 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (24, 1, date('now', 'localtime', '+25 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (25, 2, date('now', 'localtime', '+90 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (26, 1, date('now', 'localtime', '+40 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (27, 2, date('now', 'localtime', '+2 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (28, 2, date('now', 'localtime', '+30 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (29, 3, date('now', 'localtime', '+5 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (30, 2, date('now', 'localtime', '+1 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (31, 2, date('now', 'localtime', '+7 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (32, 0, date('now', 'localtime', '+2 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (33, 1, date('now', 'localtime', '+2 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  (34, 2, date('now', 'localtime', '-1 days'), 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));

INSERT INTO combos (id, name, type, description, scene_tags, steps_text, created_at) VALUES
  (1, '番茄炒蛋', 'recipe', '经典下饭菜', '["随便","待客","加班"]', '1. 番茄切块，鸡蛋打散。\n2. 热锅下油，炒熟鸡蛋盛出。\n3. 下番茄炒出汁，倒入鸡蛋翻炒调味。', '2026-01-01T00:00:00.000Z'),
  (2, '鸡胸肉沙拉', 'recipe', '清爽高蛋白', '["加班"]', '1. 鸡胸肉煎熟切片。\n2. 青菜洗净沥干。\n3. 黄瓜切丝，与鸡胸肉、青菜拌匀。', '2026-01-01T00:00:00.000Z'),
  (3, '青椒土豆丝', 'recipe', '家常素菜', '["随便"]', '1. 土豆、青椒切丝。\n2. 土豆丝焯水沥干。\n3. 热油快炒，加盐调味。', '2026-01-01T00:00:00.000Z'),
  (4, '蛋炒饭', 'recipe', '十分钟快手饭', '["加班","追剧"]', '1. 鸡蛋打散，胡萝卜切丁。\n2. 热油炒蛋，加米饭炒散。\n3. 加胡萝卜丁和盐翻炒均匀。', '2026-01-01T00:00:00.000Z'),
  (5, '番茄牛肉面', 'recipe', '暖胃汤面', '["待客"]', '1. 牛肉切片，番茄切块。\n2. 煮面捞出，另起锅炒番茄加水煮汤。\n3. 下牛肉煮熟，浇在面上。', '2026-01-01T00:00:00.000Z'),
  (6, '麻婆豆腐', 'recipe', '香辣下饭', '["随便","加班"]', '1. 豆腐切块焯水，青椒切丁。\n2. 热油炒香青椒，加豆腐。\n3. 加调味料烧入味，打入蛋液。', '2026-01-01T00:00:00.000Z'),
  (7, '香菇青菜', 'recipe', '清淡素菜', '["随便"]', '1. 香菇切片，青菜洗净。\n2. 热油炒香菇至软。\n3. 下青菜快炒，加盐出锅。', '2026-01-01T00:00:00.000Z'),
  (8, '虾仁炒蛋', 'recipe', '鲜嫩可口', '["待客"]', '1. 虾仁解冻，鸡蛋打散。\n2. 热油炒虾仁至变色。\n3. 倒入蛋液炒匀。', '2026-01-01T00:00:00.000Z'),
  (9, '芝士火腿三明治', 'recipe', '快捷早餐', '["早餐"]', '1. 鸡蛋煎熟，火腿切片。\n2. 叠放鸡蛋、火腿、芝士。\n3. 对切即可。', '2026-01-01T00:00:00.000Z'),
  (10, '玉米胡萝卜汤', 'recipe', '清甜暖汤', '["随便","早餐"]', '1. 玉米切段，胡萝卜、洋葱切块。\n2. 加水煮沸。\n3. 转小火煮 20 分钟调味。', '2026-01-01T00:00:00.000Z'),
  (11, '黄瓜拌鸡丝', 'recipe', '爽口凉菜', '["加班"]', '1. 鸡胸肉煮熟撕丝。\n2. 黄瓜切丝。\n3. 加调料拌匀。', '2026-01-01T00:00:00.000Z'),
  (12, '洋葱牛肉饭', 'recipe', '浓郁盖饭', '["待客","加班"]', '1. 牛肉、洋葱切片。\n2. 热油炒香洋葱，下牛肉炒熟。\n3. 盖在米饭上。', '2026-01-01T00:00:00.000Z'),
  (13, '追剧零食包', 'snack_pack', '追剧必备', '["追剧"]', NULL, '2026-01-01T00:00:00.000Z'),
  (14, '加班能量包', 'snack_pack', '加班补充能量', '["加班"]', NULL, '2026-01-01T00:00:00.000Z'),
  (15, '早餐轻食包', 'snack_pack', '简单垫肚子', '["早餐"]', NULL, '2026-01-01T00:00:00.000Z'),
  (16, '甜嘴巴组合', 'snack_pack', '甜甜的快乐', '["追剧"]', NULL, '2026-01-01T00:00:00.000Z'),
  (17, '清爽水果盘', 'fruit_pack', '日常水果组合', '["随便"]', NULL, '2026-01-01T00:00:00.000Z'),
  (18, '待客水果拼盘', 'fruit_pack', '招待客人', '["待客"]', NULL, '2026-01-01T00:00:00.000Z');

INSERT INTO combo_items (combo_id, item_id, required_qty) VALUES
  (1, 2, 2), (1, 3, 2),
  (2, 1, 1), (2, 8, 1), (2, 15, 1),
  (3, 4, 1), (3, 5, 1),
  (4, 2, 2), (4, 6, 1), (4, 13, 1),
  (5, 3, 2), (5, 7, 1), (5, 11, 1),
  (6, 9, 1), (6, 2, 1), (6, 4, 1),
  (7, 14, 3), (7, 8, 1),
  (8, 10, 1), (8, 2, 2),
  (9, 16, 2), (9, 17, 2), (9, 2, 1),
  (10, 18, 1), (10, 13, 1), (10, 12, 1),
  (11, 15, 1), (11, 1, 1),
  (12, 12, 1), (12, 11, 1), (12, 6, 1),
  (13, 19, 1), (13, 20, 1), (13, 26, 1),
  (14, 21, 1), (14, 23, 1), (14, 27, 1),
  (15, 22, 1), (15, 27, 1), (15, 21, 1),
  (16, 20, 1), (16, 28, 1), (16, 25, 1),
  (17, 29, 1), (17, 30, 1), (17, 31, 1),
  (18, 32, 1), (18, 33, 1), (18, 34, 1);

INSERT INTO favorite_items (item_id, weight, created_at) VALUES
  (2, 1, '2026-01-01T00:00:00.000Z'),
  (20, 1, '2026-01-01T00:00:00.000Z'),
  (30, 1, '2026-01-01T00:00:00.000Z');
