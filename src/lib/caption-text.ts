/** YouTube uses >> to mark a change of speaker, including standalone tokens. */
export function cleanCaptionText(text: string) {
  return text.replace(/(^|\s)(?:>{2,}|(?:&gt;){2,})\s*/g, "$1").trim();
}
