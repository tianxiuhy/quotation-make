declare module 'pdf-parse' {
  function pdfParse(buffer: Buffer): Promise<{ text: string; info?: unknown; metadata?: unknown }>
  export default pdfParse
}
