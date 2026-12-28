/**
 * Keeps punctuation attached to the word before it.
 *
 * French puts a space before ":", "?" or "»", and a dash is set between spaces
 * in both languages. With ordinary spaces a line can start with ": il connaît".
 */
export function glue(text: string): string {
  return text.replace(/ ([:;?!»%—–])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
}
