import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// `base: './'` hält alle Pfade relativ. Damit läuft der Bau unter jedem
// Projektnamen auf GitHub Pages und auch aus einem beliebigen Unterordner.
export default defineConfig({
  base: './',
  plugins: [svelte()],
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 900,
    // Die 3D-Bibliothek ändert sich selten und darf länger im Zwischenspeicher liegen als das Spiel.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] } } },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Großzügig, weil die langen Partien auf den Rechnern von GitHub ein Mehrfaches der Zeit brauchen.
    testTimeout: 180_000,
  },
});
