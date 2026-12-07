/** A file's bytes as base64, inlined into server code by `vite/server-bytes.ts`. */
declare module '*?bytes' {
  const base64: string
  // eslint-disable-next-line no-restricted-syntax -- the plugin's modules export their bytes as default, as Vite's asset imports do
  export default base64
}
