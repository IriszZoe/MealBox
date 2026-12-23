import type { LogRepository } from '@application/repositories'
import type { OpType } from '@shared/constants'
import type { OperationLog } from '@shared/types'
import type { MealLogLine } from '@domain/types'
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

interface MealLogRow {
  combo_id: number
  created_at: string
  undone: number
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
  private readonly selectMeals: SqlStatement
  private readonly selectAll: SqlStatement
  private readonly selectLatest: SqlStatement
  private readonly updateUndone: SqlStatement

  constructor(db: MealBoxDb) {
    this.insert = db.prepare(
      `INSERT INTO operation_logs (op_type, combo_id, item_id, payload_json, created_at, undone)
       VALUES (?, ?, ?, ?, ?, 0)`
    )
    this.selectMeals = db.prepare(
      `SELECT combo_id, created_at, undone FROM operation_logs
       WHERE op_type = 'meal' AND combo_id IS NOT NULL ORDER BY id`
    )
    this.selectAll = db.prepare('SELECT * FROM operation_logs ORDER BY id DESC')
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

  listMealLogs(): MealLogLine[] {
    return (this.selectMeals.all() as MealLogRow[]).map((row) => ({
      comboId: row.combo_id,
      createdAt: row.created_at,
      undone: row.undone === 1
    }))
  }

  listLogs(): OperationLog[] {
    return (this.selectAll.all() as LogRow[]).map(toOperationLog)
  }

  getLatestActive(): OperationLog | null {
    const row = this.selectLatest.get() as LogRow | undefined
    return row ? toOperationLog(row) : null
  }

  markUndone(logId: number): void {
    this.updateUndone.run(logId)
  }
}
