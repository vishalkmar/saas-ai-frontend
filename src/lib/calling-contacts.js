/**
 * Turns a pasted or uploaded list into people to call (2026-12-21).
 *
 * Accepts what people really have: a CSV export, cells copied out of a
 * spreadsheet (tabs), or one number per line. With a heading row, every extra
 * column becomes something the agent knows about that person; without one, the
 * first column is the number and the second the name.
 */

const PHONE_HEADING = /^(phone|mobile|number|contact|whatsapp|tel)/i;
const NAME_HEADING = /^(name|full ?name|customer|contact ?name|first ?name)/i;

/** Split delimited text into rows of cells, honouring "quoted, cells". */
export function readRows(text) {
  const source = String(text ?? '').replace(/^\uFEFF/, '');
  const firstLine = source.split(/\r?\n/, 1)[0];
  const delimiter = ['\t', ';', ','].find((mark) => firstLine.includes(mark)) ?? ',';

  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    row.push(cell.trim());
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (row.some(Boolean)) rows.push(row);
    row = [];
  };
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (char === delimiter) endCell();
    else if (char === '\n') endRow();
    else if (char !== '\r') cell += char;
  }
  endRow();
  return rows;
}

/**
 * @param {string} text
 * @returns {{ contacts: {phone: string, name?: string, context?: Record<string, string>}[], details: string[] }}
 *   `details`: the extra columns the agent will know about.
 */
export function parseContacts(text) {
  const rows = readRows(text);
  if (rows.length === 0) return { contacts: [], details: [] };

  // A heading row has no phone number in it anywhere.
  const headed = !rows[0].some((cell) => cell.replace(/\D/g, '').length >= 7);
  const headings = headed ? rows[0] : [];
  let phoneAt = headings.findIndex((heading) => PHONE_HEADING.test(heading) && !NAME_HEADING.test(heading));
  if (phoneAt < 0) phoneAt = 0;
  let nameAt = headings.findIndex((heading, index) => index !== phoneAt && NAME_HEADING.test(heading));
  if (!headed) nameAt = 1;

  const details = headings
    .map((heading, index) => ({ heading: heading.slice(0, 60), index }))
    .filter(({ heading, index }) => heading && index !== phoneAt && index !== nameAt)
    .slice(0, 30);

  const contacts = rows.slice(headed ? 1 : 0).flatMap((cells) => {
    const phone = cells[phoneAt] ?? '';
    if (!phone) return [];
    const name = nameAt >= 0 ? (cells[nameAt] ?? '') : '';
    const context = Object.fromEntries(
      details.filter(({ index }) => cells[index]).map(({ heading, index }) => [heading, cells[index].slice(0, 500)]),
    );
    return [
      {
        // Never longer than the server takes: a stray sentence is reported as
        // "not a phone number" instead of refusing the whole list.
        phone: phone.slice(0, 60),
        ...(name ? { name: name.slice(0, 80) } : {}),
        ...(Object.keys(context).length > 0 ? { context } : {}),
      },
    ];
  });
  return { contacts, details: details.map(({ heading }) => heading) };
}

/** `city: Pune` lines, as typed on the test screen, into the same shape. */
export function parseDetails(text) {
  return Object.fromEntries(
    String(text ?? '')
      .split(/\r?\n/)
      .map((line) => line.split(/:(.*)/s))
      .filter(([key, value]) => key?.trim() && value?.trim())
      .slice(0, 30)
      .map(([key, value]) => [key.trim().slice(0, 60), value.trim().slice(0, 500)]),
  );
}
