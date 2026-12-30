/**
 * Pix "copia e cola" estático (BR Code / EMV) com valor. 100% client-side:
 * não fala com banco nenhum, só monta o texto que o app do banco entende.
 */

/** CRC16/CCITT-FALSE (poly 0x1021, init 0xFFFF) exigido no fim do BR Code. */
export function crc16(texto: string): string {
  let crc = 0xffff
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

function campo(id: string, valor: string): string {
  return id + String(valor.length).padStart(2, '0') + valor
}

/** Maiúsculas, sem acento, só ASCII imprimível, cortado no limite do campo. */
function limpar(s: string, max: number): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .slice(0, max)
}

/** CPF/CNPJ formatados viram só dígitos; e-mail, +55… e chave aleatória ficam como estão. */
export function normalizarChavePix(chave: string): string {
  const c = chave.trim()
  if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(c) || /^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(c)) return c.replace(/\D/g, '')
  if (c.startsWith('+')) return '+' + c.replace(/\D/g, '')
  return c
}

export interface PixParams {
  chave: string
  valor: number
  nome: string
  cidade?: string
}

export function gerarPixCopiaECola({ chave, valor, nome, cidade = 'SAO PAULO' }: PixParams): string {
  const k = normalizarChavePix(chave)
  if (!k) throw new Error('Chave Pix vazia.')
  if (!isFinite(valor) || valor <= 0) throw new Error('Valor do Pix deve ser maior que zero.')
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', k)
  const corpo =
    campo('00', '01') +
    campo('01', '11') +
    campo('26', conta) +
    campo('52', '0000') +
    campo('53', '986') +
    campo('54', valor.toFixed(2)) +
    campo('58', 'BR') +
    campo('59', limpar(nome, 25) || 'RECEBEDOR') +
    campo('60', limpar(cidade, 15) || 'SAO PAULO') +
    campo('62', campo('05', '***')) +
    '6304'
  return corpo + crc16(corpo)
}
