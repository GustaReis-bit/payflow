/** Começos que fazem o Excel e o LibreOffice tratarem a célula como fórmula. */
const FORMULA = /^[=+\-@\t\r]/;

const cell = (value: string | number) => {
  let text = String(value);
  if (FORMULA.test(text)) text = `'${text}`;
  return /[;"\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** CSV no padrão do Excel em português: ponto e vírgula, BOM e quebra de linha CRLF. */
export const toCsv = (rows: (string | number)[][]) =>
  `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
