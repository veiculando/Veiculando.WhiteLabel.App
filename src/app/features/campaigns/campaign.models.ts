// Contrato do BFF para Minhas Campanhas (PR #92 do Veiculando.WhiteLabel.Api, TP 4.1).
// O front não calcula autorização nem dinheiro: podeEditar, podeVerRelatorio,
// verbaDisponivel e as somas vêm prontos do servidor.

export type CampaignStatus = 'rascunho' | 'aguardando_producao' | 'em_exibicao' | 'concluida' | 'cancelada';
export type CheckingState = 'indisponivel' | 'parcial' | 'concluido';
export type ClientsProfile = 'agencia' | 'anunciante_direto' | 'carteira';

/** GET /api/wl/app/clients/{id} — Detalhes do Anunciante (VEI-RD-195). Comissão em percentual (12 = 12%). */
export interface AnuncianteDetalhe {
  id: number; nome: string; razaoSocial: string | null; cnpj: string | null; cidade: string | null; uf: string | null;
  logoUrl: string | null; campanhasAtivas: number;
  kyc: { status: string; analisadoEm: string | null; documentos: Array<{ tipo: string; nome: string; enviadoEm: string }> };
  vinculo: { comissaoAgencia: number | null; inicio: string | null; fim: string | null } | null;
  historico: Array<{ evento: string; status: string; motivo: string | null; em: string }>;
}

/** GET /api/wl/app/clients — carteira autorizada da sessão (VEI-RD-67e). */
/** VEI-RD-194a: logoUrl e campanhasAtivas aparecem no card do gateway (opcionais até o BFF publicar). */
export interface AppClient { id: number; nome: string; cnpj: string; logoUrl?: string | null; campanhasAtivas?: number; }
export interface AppClients { perfil: ClientsProfile; podeAdicionarAnunciante: boolean; clientes: AppClient[]; }

/** Item de GET /api/wl/app/campaigns[?clienteId=]. */
export interface CampaignSummary {
  codigo: string;
  nome: string;
  status: CampaignStatus;
  anunciante: AppClient;
  dataInicio: string | null;
  dataFim: string | null;
  budgetTotal: number;
  pedidosConfirmados: number;
  pedidosPendentes: number;
}

/** Ponto reservado num pedido (VEI-SUP-79). */
export interface CampaignOrderItem {
  codigo: string;
  suporte: string | null;
  endereco: string | null;
  bairro: string | null;
  referencia: string | null;
  valor: number;
}

export interface CampaignOrderRow {
  estado: string;
  cidade: string;
  codigo: string;
  periodo: { codigo: string; dataInicio: string; dataFim: string };
  status: string;
  simulacao: boolean;
  /** VEI-SUP-60: a exibidora confirmou e falta a agência aprovar (gera o PI). */
  podeAprovar?: boolean;
  /** VEI-RD-190: códigos dos PIs desta exibidora gerados para o pedido. */
  pedidosInsercao?: string[];
  /** VEI-SUP-79: pontos reservados no pedido. */
  itens?: CampaignOrderItem[];
  pecas: number;
  valor: number;
  /** VEI-RD-196: data da última alteração do pedido (coluna do Figma); aparece quando o BFF mandar. */
  ultimaAtualizacao?: string | null;
}

/** GET /api/wl/app/campaigns/{codigo}. */
export interface CampaignDetail extends CampaignSummary {
  produto: string | null;
  job: string | null;
  agencia: string | null;
  /** Só desta exibidora; null quando a campanha não tem verba (peer review I1). */
  verbaDisponivel: number | null;
  /** VEI-RD-196: subtítulos dos cards de valores (Figma); aparecem quando o BFF mandar. */
  descontoNegociadoPercentual?: number | null;
  comissaoAgencia?: number | null;
  totalPecas: number;
  pecasConfirmadas: number;
  pecasPendentes: number;
  pecasPublicadas: number;
  podeVerRelatorio: boolean;
  podeEditar: boolean;
  /** VEI-RD-192: a sessão pode repetir os pedidos desta campanha em outros períodos. */
  podeRepetirPedido?: boolean;
  pedidos: CampaignOrderRow[];
  motivos: unknown[];
  layouts: unknown[];
  producao: unknown[];
  checking: { estado: CheckingState };
}

/** Corpo comum do POST checkout/context/campaigns e do PUT campaigns/{codigo}. */
export interface CampaignInput {
  name: string;
  product: string;
  job?: string;
  startDate: string;
  endDate: string;
  budget: number | null;
}

export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  rascunho: 'Rascunho',
  aguardando_producao: 'Aguardando Produção',
  em_exibicao: 'Em Exibição',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
};

export const CAMPAIGN_STATUSES = Object.keys(CAMPAIGN_STATUS_LABEL) as CampaignStatus[];

/**
 * Para onde "Minhas Campanhas" leva a sessão (VEI-RD-67a), a partir do que o BFF devolveu.
 * Anunciante direto e carteira com um cliente vão direto ao painel; com mais de um, ao gateway;
 * sem nenhum, o painel mostra o estado vazio (a agência que pode adicionar vai ao gateway).
 */
export function destinoMinhasCampanhas(clients: AppClients, clienteId: number | null):
  { tipo: 'painel'; clienteId: number | null } | { tipo: 'gateway' } {
  const ids = clients.clientes.map(c => c.id);
  if (clienteId !== null && ids.includes(clienteId)) return { tipo: 'painel', clienteId };
  // VEI-RD-67j: agência sem cliente vai ao gateway, onde adiciona anunciante e acompanha os pedidos.
  if (clients.perfil === 'agencia' && !ids.length && clients.podeAdicionarAnunciante) return { tipo: 'gateway' };
  if (clients.perfil === 'anunciante_direto' || ids.length <= 1) return { tipo: 'painel', clienteId: ids[0] ?? null };
  return { tipo: 'gateway' };
}

/** Mensagens de um erro do BFF: `{ message, details[] }` nos 400, `{ message }` nos demais. */
export function mensagensDoServidor(error: unknown, fallback: string): string[] {
  const body = (error as { error?: { message?: unknown; details?: unknown } } | null)?.error;
  const details = Array.isArray(body?.details) ? body.details.filter((d): d is string => typeof d === 'string' && !!d) : [];
  if (details.length) return details;
  return [typeof body?.message === 'string' && body.message ? body.message : fallback];
}

/** Busca do gateway: nome, razão social ou CNPJ (com ou sem máscara). */
export function filtrarClientes(clientes: AppClient[], termo: string): AppClient[] {
  const texto = termo.trim().toLowerCase();
  // Só trata como CNPJ quando o termo é número com ou sem máscara ("cliente 2" é nome).
  const digitos = /^[\d.\/\s-]+$/.test(termo.trim()) ? termo.replace(/\D/g, '') : '';
  if (!texto) return clientes;
  return clientes.filter(c => c.nome.toLowerCase().includes(texto) || (!!digitos && (c.cnpj ?? '').replace(/\D/g, '').includes(digitos)));
}

/** Linha da aba Produção (VEI-RD-165): peças do mesmo suporte e formato de arte final. */
export interface ProductionRow {
  suporte: string;
  midia: 'impressa' | 'digital' | null;
  formato: string | null;
  dimensao: string | null;
  resolucao: string | null;
  duracao: number | null;
  extensoesAceitas: string | null;
  especificacaoCriacao: string | null;
  especificacaoArquivo: string | null;
  quantidade: number;
}

/** Filtro de status dos pedidos, igual ao Veiculando.Web: 1 aprovados; 2 + em andamento; 3 + simulações. */
export type ProductionFilter = 1 | 2 | 3;

export const PRODUCTION_FILTERS: { value: ProductionFilter; label: string }[] = [
  { value: 1, label: 'Aprovados' },
  { value: 2, label: 'Aprovados e em andamento' },
  { value: 3, label: 'Com simulações' },
];

/** Extensões gravadas pelo Core ("pdf;ai" ou "pdf,ai") em lista legível. */
export function extensoes(valor: string | null): string {
  return (valor ?? '').split(/[;,|\s]+/).map(e => e.trim().replace(/^\./, '').toUpperCase()).filter(Boolean).join(', ') || '—';
}

/** Aba Arte Final (VEI-RD-166): GET /api/wl/app/campaigns/{code}/arte-final. */
export interface ArtMotivo { id: number; codigo: string; nome: string; descricao: string | null; }
export interface ArtFormato {
  id: number; nome: string; midia: 'impressa' | 'digital'; dimensao: string | null; resolucao: string | null;
  duracao: number | null; extensoes: string[]; especificacaoCriacao: string | null; especificacaoArquivo: string | null;
}
export interface ArtLayout { id: number; idMotivo: number; idFormato: number; arquivo: string | null; enviadoEm: string; formatoNaCampanha: boolean; }
export interface CampaignArt { podeEditar: boolean; tamanhoMaximo: number; motivos: ArtMotivo[]; formatos: ArtFormato[]; layouts: ArtLayout[]; }

/** Extensão do arquivo aceita pelo formato (mesma regra do BFF). */
export function extensaoAceita(arquivo: string, aceitas: string[]): boolean {
  const ext = arquivo.includes('.') ? arquivo.split('.').pop()!.toLowerCase() : '';
  return aceitas.includes(ext);
}

/** VEI-RD-192: GET .../pedidos/{pedido}/repeticao. */
export type RepeatSituation = 'disponivel' | 'parcial' | 'bloqueado';
export interface RepeatOption {
  codigo: string; dataInicio: string; dataFim: string; situacao: RepeatSituation; motivo: string | null;
  pecasLivres: number; pecasIndisponiveis: string[]; valor: number; substituiSimulacao: boolean; ampliaCampanha: boolean;
}
export interface RepeatOptions {
  campanha: string; pedido: string; dataFimCampanha: string; pecas: string[]; maximoPeriodos: number; periodos: RepeatOption[];
}
/** POST .../repeticao/cotacao. */
export interface RepeatQuote {
  periodo: string; dataInicio: string; dataFim: string; quoteId: string; total: number; expiresAt: string;
  pecas: number; pecasIndisponiveis: string[];
}
export interface RepeatQuotes {
  cotacoes: RepeatQuote[]; falhas: { periodo: string; motivo: string }[]; total: number;
  dataFimCampanha: string; novaDataFimCampanha: string | null;
}
/** POST .../repeticao: 200 mesmo com falha parcial; o resultado vem por período. */
export interface RepeatResult {
  resultados: { periodo: string; quoteId: string; confirmado: boolean; pedidos: string[]; total: number; motivo: string | null }[];
  confirmados: number; total: number; dataFimCampanha: string;
}

/** "Marcar todos os disponíveis": só os livres por inteiro, até o limite; parcial e bloqueado ficam de fora. */
export function periodosDisponiveis(periodos: RepeatOption[], maximo: number): string[] {
  return periodos.filter(p => p.situacao === 'disponivel').slice(0, maximo).map(p => p.codigo);
}

/** VEI-RD-69: GET /api/wl/app/campaigns/{codigo}/pedidos/{pedido}. Valores só desta exibidora. */
export interface OrderDetail {
  codigo: string;
  status: string;
  simulacao: boolean;
  campanha: { codigo: string; nome: string };
  anunciante: string;
  estado: string;
  cidade: string;
  periodo: { codigo: string; dataInicio: string; dataFim: string };
  financeiro: {
    valorTabela: number;
    descontoNegociado: number;
    descontoNegociadoPercentual: number;
    valorBruto: number;
    comissaoAgencia: number;
    comissaoAgenciaPercentual: number;
    valorLiquidoVeiculacao: number;
  };
  execucao: {
    budget: number;
    confirmadas: { pecas: number; valor: number };
    emAberto: { pecas: number; valor: number };
    publicadas: { pecas: number; valor: number };
  };
  itens: OrderDetailItem[];
}

export interface OrderDetailItem {
  codigo: string;
  temFoto: boolean;
  suporte: string | null;
  endereco: string;
  bairro: string | null;
  periodo: string;
  status: string;
  valorTabela: number;
  desconto: number;
  descontoPercentual: number;
  valorBruto: number;
}

/** Percentual de `parte` em `todo`, 0 quando não há total (evita NaN na barra). */
export function percentual(parte: number, todo: number): number {
  return todo > 0 ? Math.round((parte / todo) * 1000) / 10 : 0;
}

/** GET /api/wl/app/campaigns/{code}/checking (VEI-RD-199): peças desta exibidora com as fotos aprovadas. */
export interface CheckingPeca {
  idPedidoItem: number; codigo: string; suporte: string | null; endereco: string | null; bairro: string | null;
  cidade: string | null; pedido: string; inicio: string; fim: string; fotos: Array<{ id: number; enviadaEm: string }>;
}
export interface CampaignChecking { comprovadas: number; total: number; pecas: CheckingPeca[]; }
