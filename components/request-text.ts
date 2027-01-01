// Textarea selection offsets count CRLF as a single newline.
function rawOffset(source: string, textareaOffset: number) {
  let raw = 0;
  for (let visible = 0; visible < textareaOffset && raw < source.length; visible++) {
    raw += source.startsWith("\r\n", raw) ? 2 : 1;
  }
  return raw;
}

export function normalizeTextareaValue(value: string) {
  return value.replace(/\r\n?/g, "\n");
}

export function replaceTextareaRange(source: string, start: number, end: number, replacement: string) {
  return source.slice(0, rawOffset(source, start)) + replacement + source.slice(rawOffset(source, end));
}

export function applyTextareaEdit(source: string, edited: string) {
  const previous = normalizeTextareaValue(source);
  let start = 0;
  let previousEnd = previous.length;
  let editedEnd = edited.length;

  while (start < previousEnd && start < editedEnd && previous[start] === edited[start]) start++;
  while (previousEnd > start && editedEnd > start && previous[previousEnd - 1] === edited[editedEnd - 1]) {
    previousEnd--;
    editedEnd--;
  }

  return replaceTextareaRange(source, start, previousEnd, edited.slice(start, editedEnd));
}
