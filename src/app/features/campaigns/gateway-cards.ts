import { Representacao } from '../../core/anunciantes/anunciantes.service';
import { AppClient } from './campaign.models';

/**
 * VEI-RD-194: um card do gateway "Selecione o Anunciante" (Figma, prancha Minhas Campanhas).
 * Junta os clientes com vínculo vigente (GET /app/clients) e os pedidos de representação da
 * agência (GET /app/anunciantes) que ainda não viraram cliente ou cujo vínculo expirou.
 */
export type KycFiltro = 'Aprovado' | 'PendenteAnalise' | 'AjustesSolicitados' | 'Rascunho' | 'Reprovado';
export type VinculoFiltro = 'ativo' | 'expirado' | 'sem_vinculo';
export type Tom = 'verde' | 'dourado' | 'vinho' | 'cinza';

export interface GatewayCard {
  chave: string;
  nome: string;
  cnpj: string | null;
  logoUrl: string | null;
  selo: { texto: string; tom: Tom };
  kyc: KycFiltro;
  vinculo: VinculoFiltro;
  /** Linha do rodapé: campanhas ativas, data de envio, motivo do ajuste ou data de expiração. */
  rodape: string;
  acao: { texto: string; link: string; queryParams?: Record<string, number>; primaria: boolean } | null;
  /** VEI-RD-195: o lápis abre Detalhes do Anunciante (só cliente vigente). */
  detalhe?: string;
}

export const KYC_OPCOES: Array<{ valor: KycFiltro; texto: string }> = [
  { valor: 'Aprovado', texto: 'Aprovado' },
  { valor: 'PendenteAnalise', texto: 'Em análise' },
  { valor: 'AjustesSolicitados', texto: 'Ajustes solicitados' },
  { valor: 'Rascunho', texto: 'Cadastro não enviado' },
  { valor: 'Reprovado', texto: 'Reprovado' },
];

export const VINCULO_OPCOES: Array<{ valor: VinculoFiltro; texto: string }> = [
  { valor: 'ativo', texto: 'Vínculo ativo' },
  { valor: 'expirado', texto: 'Vínculo expirado' },
  { valor: 'sem_vinculo', texto: 'Sem vínculo' },
];

const NOVO = '/anunciante/clientes/novo';

/** dd MMM yyyy em português, sem depender do locale carregado (o rodapé é texto). */
export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return '';
  const data = new Date(iso.length <= 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(data.getTime())) return '';
  const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  return `${String(data.getDate()).padStart(2, '0')} ${meses[data.getMonth()]} ${data.getFullYear()}`;
}

export function mascaraCnpj(cnpj: string | null | undefined): string | null {
  const d = (cnpj ?? '').replace(/\D/g, '');
  return d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : (cnpj || null);
}

const plural = (n: number) => `${n} ${n === 1 ? 'campanha ativa' : 'campanhas ativas'}`;

function cardDaRepresentacao(r: Representacao, hoje: Date): GatewayCard | null {
  const base = { chave: `r-${r.id}`, nome: r.nome || r.razaoSocial || mascaraCnpj(r.cnpj) || 'Anunciante', cnpj: mascaraCnpj(r.cnpj), logoUrl: null };
  switch (r.status) {
    case 'Rascunho':
      return { ...base, kyc: 'Rascunho', vinculo: 'sem_vinculo', selo: { texto: 'Cadastro não enviado', tom: 'cinza' },
        rodape: `Rascunho salvo em ${dataCurta(r.atualizadoEm)}`, acao: { texto: 'Continuar cadastro', link: NOVO, primaria: false } };
    case 'PendenteAnalise':
      return { ...base, kyc: 'PendenteAnalise', vinculo: 'sem_vinculo', selo: { texto: 'KYC em análise', tom: 'dourado' },
        rodape: `Enviado em ${dataCurta(r.atualizadoEm)}`, acao: { texto: 'Acompanhar', link: NOVO, primaria: false } };
    case 'AjustesSolicitados':
      return { ...base, kyc: 'AjustesSolicitados', vinculo: 'sem_vinculo', selo: { texto: 'Ajustes solicitados', tom: 'vinho' },
        rodape: r.motivo || 'A exibidora pediu ajustes no cadastro.', acao: { texto: 'Corrigir pendências', link: NOVO, primaria: false } };
    case 'Reprovado':
      return { ...base, kyc: 'Reprovado', vinculo: 'sem_vinculo', selo: { texto: 'Reprovado', tom: 'vinho' },
        rodape: r.motivo || 'A exibidora não aprovou o cadastro.', acao: { texto: 'Ver pedido', link: NOVO, primaria: false } };
    case 'Aprovado': {
      // Aprovado e fora da carteira vigente: o contrato venceu.
      const fim = r.fimContrato ? new Date(`${r.fimContrato.slice(0, 10)}T23:59:59`) : null;
      if (!fim || fim >= hoje) return null;
      return { ...base, kyc: 'Aprovado', vinculo: 'expirado', selo: { texto: 'Vínculo expirado', tom: 'vinho' },
        rodape: `Expirado em ${dataCurta(r.fimContrato)}`, acao: { texto: 'Renovar vínculo', link: NOVO, primaria: false } };
    }
    default:
      return null;
  }
}

/**
 * Cards na ordem: clientes vigentes (como vieram, por nome) e depois os pedidos que pedem ação.
 * Um cliente vigente esconde os pedidos dele; vários pedidos do mesmo cliente viram um card,
 * o mais recente.
 */
export function montarCards(clientes: AppClient[], representacoes: Representacao[], hoje = new Date()): GatewayCard[] {
  const vigentes = new Set(clientes.map(c => c.id));
  const cards: GatewayCard[] = clientes.map(c => ({
    chave: `c-${c.id}`, nome: c.nome, cnpj: mascaraCnpj(c.cnpj), logoUrl: c.logoUrl ?? null,
    kyc: 'Aprovado', vinculo: 'ativo', selo: { texto: 'Vínculo ativo', tom: 'verde' },
    rodape: plural(c.campanhasAtivas ?? 0),
    acao: { texto: 'Ver campanhas', link: '/anunciante/campanhas', queryParams: { clienteId: c.id }, primaria: true },
    detalhe: `/anunciante/clientes/${c.id}`,
  }));
  const maisRecente = new Map<string, Representacao>();
  for (const r of representacoes) {
    if (r.clienteId && vigentes.has(r.clienteId)) continue;
    const chave = r.clienteId ? `id-${r.clienteId}` : `cnpj-${(r.cnpj ?? r.id).replace(/\D/g, '')}`;
    const atual = maisRecente.get(chave);
    if (!atual || (r.atualizadoEm ?? '') > (atual.atualizadoEm ?? '')) maisRecente.set(chave, r);
  }
  for (const r of maisRecente.values()) {
    const card = cardDaRepresentacao(r, hoje);
    if (card) cards.push(card);
  }
  return cards;
}

export function filtrarCards(cards: GatewayCard[], termo: string, kyc: KycFiltro | '', vinculo: VinculoFiltro | ''): GatewayCard[] {
  const texto = termo.trim().toLowerCase();
  // Só trata como CNPJ quando o termo é número com ou sem máscara ("cliente 2" é nome).
  const digitos = /^[\d.\/\s-]+$/.test(termo.trim()) ? termo.replace(/\D/g, '') : '';
  return cards.filter(card =>
    (!kyc || card.kyc === kyc) &&
    (!vinculo || card.vinculo === vinculo) &&
    (!texto || card.nome.toLowerCase().includes(texto) || (!!digitos && (card.cnpj ?? '').replace(/\D/g, '').includes(digitos))));
}
