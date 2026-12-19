// Vite otherwise uses a different JSX runtime for plain JSX and TypeScript.
export default {
  esbuild: {
    jsx: 'automatic',
    jsxImportSource: './localize'
  }
}
