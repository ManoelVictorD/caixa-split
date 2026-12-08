import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

/**
 * Persistência SQLite (better-sqlite3, síncrono, prepared statements em tudo).
 * Simulações são append-only: nunca UPDATE nem DELETE em `simulations`.
 * A tabela `idempotency` garante que a mesma chave + mesmo corpo devolve a
 * mesma simulação (nunca processa 2×). Dinheiro sempre em centavos inteiros.
 * Nenhum dado pessoal é persistido: a razão de vendas é guardada apenas
 * como resumo agregado (totais), nunca venda a venda.
 */

export interface SimulationRow {
  id: string;
  phase: string;
  tax_data_version: string;
  sales_count: number;
  gross_cents: number;
  peak_gap_cents: number;
  peak_gap_date: string;
  final_gap_cents: number;
  total_withheld_cents: number;
  total_refunded_cents: number;
  result_json: string;
  created_at: string;
}

export class CaixaSplitDb {
  private db: Database.Database;

  constructor(dbPath: string) {
    if (dbPath !== ":memory:") mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new Database(dbPath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS simulations (
        id TEXT PRIMARY KEY,
        phase TEXT NOT NULL,
        tax_data_version TEXT NOT NULL,
        sales_count INTEGER NOT NULL,
        gross_cents INTEGER NOT NULL,
        peak_gap_cents INTEGER NOT NULL,
        peak_gap_date TEXT NOT NULL,
        final_gap_cents INTEGER NOT NULL,
        total_withheld_cents INTEGER NOT NULL,
        total_refunded_cents INTEGER NOT NULL,
        result_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS idempotency (
        key TEXT PRIMARY KEY,
        body_hash TEXT NOT NULL,
        simulation_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (simulation_id) REFERENCES simulations(id)
      );
      CREATE INDEX IF NOT EXISTS idx_simulations_created ON simulations(created_at DESC);
    `);
  }

  insertSimulation(row: Omit<SimulationRow, "created_at">): void {
    const stmt = this.db.prepare(`
      INSERT INTO simulations
        (id, phase, tax_data_version, sales_count, gross_cents, peak_gap_cents,
         peak_gap_date, final_gap_cents, total_withheld_cents, total_refunded_cents,
         result_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      row.id,
      row.phase,
      row.tax_data_version,
      row.sales_count,
      row.gross_cents,
      row.peak_gap_cents,
      row.peak_gap_date,
      row.final_gap_cents,
      row.total_withheld_cents,
      row.total_refunded_cents,
      row.result_json,
      new Date().toISOString(),
    );
  }

  getSimulation(id: string): SimulationRow | undefined {
    return this.db.prepare("SELECT * FROM simulations WHERE id = ?").get(id) as
      | SimulationRow
      | undefined;
  }

  listSimulations(limit: number, offset: number): SimulationRow[] {
    return this.db
      .prepare(
        "SELECT * FROM simulations ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
      )
      .all(limit, offset) as SimulationRow[];
  }

  countSimulations(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS n FROM simulations").get() as { n: number };
    return row.n;
  }

  /** Devolve o id da simulação já processada para (chave, corpo), se houver. */
  findIdempotent(key: string, bodyHash: string): string | undefined {
    const row = this.db
      .prepare("SELECT simulation_id FROM idempotency WHERE key = ? AND body_hash = ?")
      .get(key, bodyHash) as { simulation_id: string } | undefined;
    return row?.simulation_id;
  }

  saveIdempotent(key: string, bodyHash: string, simulationId: string): void {
    this.db
      .prepare(
        "INSERT OR IGNORE INTO idempotency (key, body_hash, simulation_id, created_at) VALUES (?, ?, ?, ?)",
      )
      .run(key, bodyHash, simulationId, new Date().toISOString());
  }

  close(): void {
    this.db.close();
  }
}

export function hashBody(body: unknown): string {
  return createHash("sha256").update(JSON.stringify(body)).digest("hex");
}
