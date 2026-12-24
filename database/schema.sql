PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('ingredient', 'snack', 'fruit')),
  unit TEXT,
  icon TEXT,
  calories_per_unit REAL,
  scene_tags TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL UNIQUE REFERENCES items(id) ON DELETE CASCADE,
  quantity REAL NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  expire_date TEXT,
  min_quantity REAL NOT NULL DEFAULT 0 CHECK (min_quantity >= 0),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS combos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('recipe', 'snack_pack', 'fruit_pack')),
  description TEXT,
  scene_tags TEXT,
  steps_text TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS combo_items (
  combo_id INTEGER NOT NULL REFERENCES combos(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  required_qty REAL NOT NULL CHECK (required_qty > 0),
  PRIMARY KEY (combo_id, item_id)
);

CREATE TABLE IF NOT EXISTS shopping_list (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  suggested_qty REAL NOT NULL CHECK (suggested_qty > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
  reason TEXT NOT NULL CHECK (reason IN ('missing_for_recipe', 'low_stock')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS operation_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  op_type TEXT NOT NULL CHECK (op_type IN ('meal', 'snack', 'fruit', 'waste', 'restock')),
  combo_id INTEGER REFERENCES combos(id),
  item_id INTEGER REFERENCES items(id),
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  undone INTEGER NOT NULL DEFAULT 0 CHECK (undone IN (0, 1))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS favorite_items (
  item_id INTEGER PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  weight INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inventory_expire ON inventory(expire_date);
CREATE INDEX IF NOT EXISTS idx_combos_type ON combos(type);
CREATE INDEX IF NOT EXISTS idx_operation_logs_created ON operation_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_shopping_list_status ON shopping_list(status);

-- 同一物品同一时间最多一条待补货记录（应用层 upsertPending 已保证，索引作兜底）
CREATE UNIQUE INDEX IF NOT EXISTS ux_shopping_list_pending_item ON shopping_list(item_id) WHERE status = 'pending';

-- 版本标记：区分“全新数据库”与“被用户清空的库”，防止空物品库被误判为新库而重置数据
-- v2：operation_logs.op_type 允许 restock（补货入库可撤销日志）
PRAGMA user_version = 2;
