// Vite hands an imported font file over as the URL it serves it at.
declare module '*.woff2' {
  const url: string
  export default url
}
