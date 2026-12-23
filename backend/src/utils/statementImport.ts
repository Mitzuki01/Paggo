import { createHash } from 'node:crypto';
/**
 * Parser de extratos bancários para a importação de transações.
 * Suporta OFX (SGML dos bancos BR) e CSV simples (data;descricao;valor ou com vírgula).
 * Tudo roda no servidor — nada do extrato sai para serviços externos.
 */
export interface ImportedTransaction {
  kind: 'receita' | 'despesa';
  amount: number;
  date: string; // aaaa-mm-dd
  description: string;
  /** ID estável do lançamento no extrato — OFX usa FITID; CSV usa hash da linha. Reimportar o mesmo arquivo não duplica. */
  externalId: string;
}

const clean = (v: string) => v.replace(/\s+/g, ' ').trim();

/** Hash estável de uma linha CSV (sem FITID no formato). */
const csvFingerprint = (date: string, description: string, amount: number) =>
  createHash('sha256').update(`${date}|${amount.toFixed(2)}|${description.toLowerCase()}`).digest('hex').slice(0, 32);

/** OFX: <STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20250110120000<TRNAMT>-45.90<MEMO>IFOOD */
export function parseOfx(content: string): ImportedTransaction[] {
  const out: ImportedTransaction[] = [];
  const blocks = content.match(/<STMTTRN>[\s\S]*?(?=<STMTTRN>|$)/g) ?? [];
  for (const block of blocks) {
    const get = (tag: string) => {
      const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`));
      return m ? clean(m[1]) : '';
    };
    const rawAmount = Number(get('TRNAMT').replace(',', '.'));
    const rawDate = get('DTPOSTED').replace(/\[.*\]/, '').slice(0, 8);
    const memo = get('MEMO') || get('NAME') || 'Sem descrição';
    if (!Number.isFinite(rawAmount) || rawAmount === 0 || !/^\d{8}$/.test(rawDate)) continue;
    // FITID é o identificador oficial do OFX; na falta, hash dos campos.
    const fitid = get('FITID') || createHash('sha256').update(block).digest('hex').slice(0, 32);
    out.push({
      kind: rawAmount > 0 ? 'receita' : 'despesa',
      amount: Math.abs(rawAmount),
      date: `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`,
      description: memo.slice(0, 200),
      externalId: fitid.slice(0, 64),
    });
  }
  return out;
}

/**
 * CSV: linhas "aaaa-mm-dd;descrição;valor" ou "dd/mm/aaaa,descrição,valor".
 * Ignora cabeçalho. Valor negativo = despesa; coluna extra "tipo" opcional.
 */
export function parseCsv(content: string): ImportedTransaction[] {
  const out: ImportedTransaction[] = [];
  for (const line of content.split(/\r?\n/)) {
    const cols = line.split(line.includes(';') ? ';' : ',').map(clean);
    if (cols.length < 3) continue;
    const [rawDate, rawDesc, rawValue] = cols;
    if (!rawDesc || /desc|descri/i.test(rawDesc)) continue;
    const iso = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const br = rawDate.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    const date = iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : br ? `${br[3]}-${br[2]}-${br[1]}` : '';
    if (!date) continue;
    // "1.234,56" ou "1,234.56": o separador mais à direita é o decimal.
    const digits = rawValue.replace(/[^\d,.-]/g, '');
    const norm =
      digits.includes(',') && digits.includes('.')
        ? digits.lastIndexOf(',') > digits.lastIndexOf('.')
          ? digits.replace(/\./g, '').replace(',', '.')
          : digits.replace(/,/g, '')
        : digits.replace(',', '.');
    const value = Number(norm);
    if (!Number.isFinite(value) || value === 0) continue;
    out.push({
      kind: value > 0 ? 'receita' : 'despesa',
      amount: Math.abs(value),
      date,
      description: rawDesc.slice(0, 200),
      externalId: csvFingerprint(date, rawDesc.toLowerCase(), Math.abs(value)),
    });
  }
  return out;
}

/** Decide pelo conteúdo: começa com OFXHEADER ou tem <STMTTRN> = OFX. */
export function parseStatement(content: string, filename = ''): ImportedTransaction[] {
  if (/OFXHEADER|<STMTTRN>/i.test(content) || /\.ofx$/i.test(filename)) return parseOfx(content);
  return parseCsv(content);
}
