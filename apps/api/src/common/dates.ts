const saoPaulo = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });

/** Dia atual no Brasil (AAAA-MM-DD). Em UTC, a cobrança venceria às 21h da véspera. */
export const today = (now = new Date()): string => saoPaulo.format(now);

/** Colunas DATE do Postgres viram um Date à meia-noite UTC. */
export const toDate = (day: string): Date => new Date(`${day}T00:00:00Z`);
export const toDay = (date: Date): string => date.toISOString().slice(0, 10);
