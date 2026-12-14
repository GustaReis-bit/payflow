import type { Role } from '../api';

export const roles: { value: Role; label: string; ability: string }[] = [
  { value: 'viewer', label: 'Leitor', ability: 'Consulta as informações, sem alterar nada.' },
  {
    value: 'operator',
    label: 'Operador',
    ability: 'Cadastra clientes e produtos, cria e cancela cobranças.',
  },
  {
    value: 'administrator',
    label: 'Administrador',
    ability: 'Faz tudo isso e define o papel de cada pessoa.',
  },
];
