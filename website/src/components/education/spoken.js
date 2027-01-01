/**
 * The text of a heading that is spoken word by word (data-reveal="words"), handed over in the pieces a line may
 * break it into. The toolkit takes whatever stands between two spaces for one word and measures it once, so a word
 * that wraps at its own hyphen ("Repertoire-Based" in a narrow column) would be shown in one piece, past the column,
 * and then jump. As pieces of text side by side it reads, wraps and is selected exactly as before, and each piece
 * is spoken where it really stands.
 */
export const spoken = (text) => text.match(/[^-‐–—/]*[-‐–—/]+|[^-‐–—/]+$/g) ?? [text];
