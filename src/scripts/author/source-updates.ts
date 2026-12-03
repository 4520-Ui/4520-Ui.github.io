import { diffArrays } from 'diff';
import { formulaRanges } from './markdown';

interface Edit {
  start: number;
  end: number;
  before: string[];
  after: string[];
}

function lines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

/** Treat a formula as one editable unit even when nearby prose on the same line was rewritten. */
function units(text: string): string[] {
  const output: string[] = [];
  let cursor = 0;
  for (const range of formulaRanges(text)) {
    for (const line of lines(text.slice(cursor,range.start))) output.push(line);
    output.push(text.slice(range.start,range.end));
    cursor = range.end;
  }
  return output.concat(lines(text.slice(cursor)));
}

function edits(a: string[], b: string[]): Edit[] {
  const parts = diffArrays(a, b, { timeout: 180 });
  if (!parts) throw new Error('原稿改动较多。请在两份原稿间手动核对，再确认本次更新。');
  const result: Edit[] = [];
  let pos = 0;
  let edit: Edit | undefined;
  for (const part of parts) {
    if (!part.added && !part.removed) {
      edit = undefined;
      pos += part.count;
      continue;
    }
    if (!edit) {
      edit = { start: pos, end: pos, before: [], after: [] };
      result.push(edit);
    }
    if (part.removed) {
      edit.before = edit.before.concat(part.value);
      pos += part.count;
      edit.end = pos;
    } else {
      edit.after = edit.after.concat(part.value);
    }
  }
  return result;
}

export interface SourceChange {
  before: string;
  after: string;
  draftStart: number;
  draftEnd: number;
  conflict: boolean;
}

export function sourceChanges(previous: string, incoming: string, body: string): SourceChange[] {
  const base = units(previous);
  const local = edits(base, units(body));
  return edits(base, units(incoming)).map(change => {
    let shift = 0;
    let conflict = false;
    for (const edit of local) {
      if (edit.start === change.start && edit.start === edit.end && change.start === change.end) {
        conflict = true;
      } else if (edit.end <= change.start) {
        shift += edit.after.length - (edit.end - edit.start);
      } else if (edit.start < change.end || (change.start === change.end && edit.start < change.start)) {
        conflict = true;
      }
    }
    return { before: change.before.join(''), after: change.after.join(''), draftStart: change.start + shift,
      draftEnd: change.end + shift, conflict };
  });
}

export function applySourceChanges(body: string, selected: SourceChange[]): string {
  const parts = units(body);
  for (const change of [...selected].reverse()) {
    if (change.conflict || parts.slice(change.draftStart, change.draftEnd).join('') !== change.before) {
      throw new Error('发布稿的对应段落已改变，请重新核对差异。');
    }
    parts.splice(change.draftStart, change.draftEnd - change.draftStart, change.after);
  }
  return parts.join('');
}
