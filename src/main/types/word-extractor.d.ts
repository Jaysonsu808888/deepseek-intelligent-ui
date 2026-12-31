declare module 'word-extractor' {
  export interface ExtractedWordDocument {
    getBody(): string
    getHeaders(): string
    getFooters(): string
  }

  export default class WordExtractor {
    extract(input: string | Buffer): Promise<ExtractedWordDocument>
  }
}
