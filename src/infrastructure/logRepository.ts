import type { LogRepository } from '@application/repositories'
import type { OpType } from '@shared/constants'
import type { OperationLog } from '@shared/types'
import type { MealBoxDb, SqlStatement } from './db'

interface LogRow {
  id: number
  op_type: OpType
  combo_id: number | null
  item_id: number | null
  payload_json: string
  created_at: string
  undone: number
}

interface ComboIdRow {
  combo_id: number
}

function toOperationLog(row: LogRow): OperationLog {
  return {
    id: row.id,
    opType: row.op_type,
    comboId: row.combo_id,
    itemId: row.item_id,
    summary: '',
    payloadJson: row.payload_json,
    createdAt: row.created_at,
    undone: row.undone === 1
  }
}

export class LogSqliteRepository implements LogRepository {
  private readonly insert: SqlStatement
  private readonly selectMealIds: SqlStatement
  private readonly selectLatest: SqlStatement
  private readonly updateUndone: SqlStatement

  constructor(db: MealBoxDb) {
    this.insert = db.prepare(
      `INSERT INTO operation_logs (op_type, combo_id, item_id, payload_json, created_at, undone)
       VALUES (?, ?, ?, ?, ?, 0)`
    )
    this.selectMealIds = db.prepare(
      `SELECT DISTINCT combo_id FROM operation_logs
       WHERE op_type = 'meal' AND undone = 0 AND combo_id IS NOT NULL AND created_at >= ?`
    )
    this.selectLatest = db.prepare(
      'SELECT * FROM operation_logs WHERE undone = 0 ORDER BY id DESC LIMIT 1'
    )
    this.updateUndone = db.prepare('UPDATE operation_logs SET undone = 1 WHERE id = ?')
  }

  add(entry: {
    opType: OpType
    comboId: number | null
    itemId: number | null
    payloadJson: string
    createdAt: string
  }): OperationLog {
    const result = this.insert.run(entry.opType, entry.comboId, entry.itemId, entry.payloadJson, entry.createdAt)
    return {
      id: Number(result.lastInsertRowid),
      opType: entry.opType,
      comboId: entry.comboId,
      itemId: entry.itemId,
      summary: '',
      payloadJson: entry.payloadJson,
      createdAt: entry.createdAt,
      undone: false
    }
  }

  listMealComboIdsSince(sinceIso: string): number[] {
    return (this.selectMealIds.all(sinceIso) as ComboIdRow[]).map((row) => row.combo_id)
  }

  getLatestActive(): OperationLog | null {
    const row = this.selectLatest.get() as LogRow | undefined
    return row ? toOperationLog(row) : null
  }

  markUndone(logId: number): void {
    this.updateUndone.run(logId)
  }
}
