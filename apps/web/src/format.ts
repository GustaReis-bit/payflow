const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const shortDate = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const saoPaulo = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });

const DAY_MS = 24 * 60 * 60 * 1000;

export const formatMoney = (cents: number) => brl.format(cents / 100);
/** Recebe AAAA-MM-DD. Em UTC para o fuso do navegador não mudar o dia. */
export const formatDay = (day: string) => shortDate.format(new Date(`${day}T00:00:00Z`));
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
/** Dia no Brasil (AAAA-MM-DD), o mesmo critério da API para o vencimento. */
export const dayFromNow = (days: number) => saoPaulo.format(Date.now() + days * DAY_MS);
