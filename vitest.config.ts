import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    testTimeout: 15000,
    hookTimeout: 15000,
    poolOptions: {
      // better-sqlite3 é nativo e não é thread-safe entre workers;
      // rodar os testes em série dentro de um único processo.
      forks: { singleFork: true },
    },
    coverage: {
      provider: 'v8',
      reporter: ['text-summary'],
      // Elevação onda 2 (16/12/2026): medido 88,2/77,1/92,4/90,5 (stmts/branch/funcs/lines) — threshold
      // bloqueante logo abaixo do medido (ratchet, régua só sobe).
      thresholds: { statements: 85, branches: 74, functions: 90, lines: 88 },
    },

  },
});
