import { toCsv } from './csv.js';

describe('toCsv', () => {
  it('escapa separadores, aspas e neutraliza fórmulas', () => {
    expect(toCsv([['a;b', 'diz "oi"', '=HYPERLINK("x")', '-1', 12]])).toBe(
      '\uFEFF"a;b";"diz ""oi""";"\'=HYPERLINK(""x"")";\'-1;12\r\n',
    );
  });
});
