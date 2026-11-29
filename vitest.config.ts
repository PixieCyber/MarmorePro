import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Cada arquivo roda com seu próprio DynamoDB em memória (dynalite) em porta aleatória.
    fileParallelism: false
  }
});
