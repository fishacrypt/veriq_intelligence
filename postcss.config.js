import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))

// Resolve the Tailwind config relative to this file (not the process cwd) so the custom
// theme tokens (panel, line, mint, mute, ...) are always found, wherever Vite is started from.
export default {
  plugins: {
    tailwindcss: { config: path.join(root, 'tailwind.config.js') },
    autoprefixer: {},
  },
}
