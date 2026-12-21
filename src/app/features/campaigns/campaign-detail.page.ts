import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CAMPAIGN_STATUS_LABEL, CampaignDetail, CampaignOrderItem, CampaignOrderRow, CampaignStatus, mensagensDoServidor } from './campaign.models';
import { CampaignFormComponent } from './campaign-form.component';
import { CampaignArtComponent } from './campaign-art.component';
import { CampaignCheckingComponent } from './campaign-checking.component';
import { CampaignProductionComponent } from './campaign-production.component';
import { CampaignRepeatComponent } from './campaign-repeat.component';
import { CampaignsService } from './campaigns.service';

const ESTADOS: Record<string, string> = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal',
  ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
  PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};

/** Nome do estado pela sigla; se o BFF já mandar o nome, fica como veio. */
export const nomeEstado = (estado: string) => ESTADOS[estado?.trim().toUpperCase()] ?? estado;

const somar = (rows: CampaignOrderRow[]) => ({
  pecas: rows.reduce((total, row) => total + row.pecas, 0),
  valor: rows.reduce((total, row) => total + row.valor, 0),
});

/** Pedidos agrupados Estado → Cidade, na ordem que o BFF já devolve, com peças e valor de cada grupo. */
export function agruparPedidos(rows: CampaignOrderRow[]) {
  const estados = new Map<string, Map<string, CampaignOrderRow[]>>();
  for (const row of rows) {
    const cidades = estados.get(row.estado) ?? new Map<string, CampaignOrderRow[]>();
    cidades.set(row.cidade, [...(cidades.get(row.cidade) ?? []), row]);
    estados.set(row.estado, cidades);
  }
  return [...estados].map(([estado, cidades]) => ({
    estado,
    nome: nomeEstado(estado),
    ...somar([...cidades.values()].flat()),
    cidades: [...cidades].map(([cidade, pedidos]) => ({ cidade, pedidos, ...somar(pedidos) })),
  }));
}

/** Cor do selo de status do pedido (Figma: verde, cinza, dourado ou vinho). */
export function tomStatusPedido(status: string): 'verde' | 'cinza' | 'dourado' | 'vinho' {
  const s = status.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (s.includes('simula')) return 'cinza';
  if (s.includes('indispon') || s.includes('cancel') || s.includes('produc')) return 'vinho';
  if (s.includes('solicit') || s.includes('pendente')) return 'dourado';
  return 'verde';
}

/** Valor das simulações, que entram em "Pedidos pendentes" (subtítulo do Figma). */
export const valorSimulacoes = (rows: CampaignOrderRow[]) => rows.filter(row => row.simulacao).reduce((total, row) => total + row.valor, 0);

/** VEI-RD-45b/c/d/g e VEI-RD-196: detalhe da campanha no visual do Figma. Valores e permissões vêm prontos do BFF. */
@Component({
  selector: 'app-campaign-detail',
  imports: [RouterLink, CurrencyPipe, DecimalPipe, DatePipe, CampaignFormComponent, CampaignProductionComponent, CampaignArtComponent, CampaignRepeatComponent, CampaignCheckingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./campaigns.scss', './campaign-repeat.scss', './campaign-detail.scss'],
  template: `
    <article class="detail">
      <div class="crumbs">
        <nav aria-label="Você está em">
          <a routerLink="/anunciante/clientes">Minhas Campanhas</a><span aria-hidden="true">›</span>
          <a routerLink="/anunciante/campanhas" [queryParams]="voltarParams()">Painel da Campanha</a><span aria-hidden="true">›</span>
          <strong aria-current="page">Detalhes da Campanha</strong>
        </nav>
        <a class="back" routerLink="/anunciante/campanhas" [queryParams]="voltarParams()" aria-label="Voltar ao painel da campanha">←</a>
      </div>
      @if (loading()) { <p>Carregando campanha…</p> }
      @else if (notFound()) {
        <div class="empty"><h1>Campanha não encontrada</h1><p>Ela não existe ou não está na sua carteira.</p></div>
      } @else if (error()) { <p class="campaigns__error">{{ error() }}</p> }
      @if (campaign(); as item) {
        <section class="hero">
          <header class="hero__head">
            <div class="hero__logo" aria-hidden="true">▦</div>
            <div class="hero__title">
              <span class="eyebrow">Campanha</span>
              <h1>{{ item.nome }}</h1>
              <p class="hero__meta">
                <span>▤ {{ item.anunciante.nome }}</span>
                @if (item.job) { <span>▢ Job {{ item.job }}</span> }
                @if (item.dataInicio) { <span>▦ {{ item.dataInicio | date:'dd MMM':'':'pt-BR' }} — {{ item.dataFim | date:'dd MMM yyyy':'':'pt-BR' }}</span> }
              </p>
            </div>
            <div class="hero__side">
              <span [class]="'pill pill--' + item.status">{{ label(item.status) }}</span>
              <div class="hero__actions">
                @if (item.podeVerRelatorio) { <button type="button" class="outline" disabled>☰ Relatório de Locais</button> }
                <!-- VEI-RD-193: o mapa não depende do relatório; o BFF ainda manda podeVerRelatorio = false. -->
                @if (item.totalPecas) { <a class="outline" routerLink="/mapa" [queryParams]="{ campanha: item.codigo }">◎ Ver no Mapa</a> }
                @if (item.podeEditar) { <button type="button" class="outline" (click)="editOpen.set(true)">✎ Editar Campanha</button> }
              </div>
            </div>
          </header>
          <div class="kpis" aria-label="Valores da campanha nesta exibidora">
            <p class="kpi"><span class="kpi__label"><i class="ico ico--vinho" aria-hidden="true">$</i>Budget Total</span>
              <strong>{{ item.budgetTotal | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong>
              @if (item.descontoNegociadoPercentual != null) { <small>Desc. Negociado: {{ item.descontoNegociadoPercentual | number:'1.0-2':'pt-BR' }}%</small> }</p>
            <p class="kpi"><span class="kpi__label"><i class="ico ico--verde" aria-hidden="true">✓</i>Pedidos Confirmados</span>
              <strong>{{ item.pedidosConfirmados | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong>
              @if (item.comissaoAgencia != null) { <small>Comissão de Agência: {{ item.comissaoAgencia | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</small> }</p>
            <p class="kpi"><span class="kpi__label"><i class="ico ico--dourado" aria-hidden="true">◷</i>Pedidos Pendentes</span>
              <strong>{{ item.pedidosPendentes | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong>
              @if (simulacoes(item); as valor) { <small>Simulações: {{ valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</small> }</p>
            <p class="kpi" title="Verba menos os pedidos confirmados e pendentes nesta exibidora"><span class="kpi__label"><i class="ico ico--dourado" aria-hidden="true">▥</i>Verba Disponível</span>
              <strong>{{ item.verbaDisponivel === null ? '—' : (item.verbaDisponivel | currency:'BRL':'symbol':'1.2-2':'pt-BR') }}</strong></p>
          </div>
          <div class="counters">
            @for (counter of counters(item); track counter.label) {
              <div [class]="'counter counter--' + counter.tom">
                <p><span>{{ counter.label }}</span><strong>{{ counter.value | number:'1.0-0':'pt-BR' }}</strong></p>
                <div class="bar" role="progressbar" [attr.aria-label]="counter.label" aria-valuemin="0" [attr.aria-valuemax]="item.totalPecas" [attr.aria-valuenow]="counter.value">
                  <span [style.width.%]="percentual(counter.value, item.totalPecas)"></span>
                </div>
              </div>
            }
          </div>
        </section>
        <nav class="tabs-line" role="tablist">
          @for (name of tabs; track name) {
            <button type="button" role="tab" [attr.aria-selected]="tab() === name" [class.is-active]="tab() === name" (click)="tab.set(name)">{{ name }}</button>
          }
        </nav>
        @switch (tab()) {
          @case ('Pedidos') {
            <div class="section-head">
              <div><span class="eyebrow">Pedidos por localidade</span><h2>Listagem de Pedidos</h2></div>
              @if (item.podeRepetirPedido && item.pedidos.length) {
                <button type="button" class="primary" (click)="abrirEscolha()">Repetir pedidos</button>
              }
            </div>
            @if (aviso()) { <p class="campaigns__ok" role="status">{{ aviso() }}</p> }
            @if (erroAprovar()) { <p class="campaigns__error" role="alert">{{ erroAprovar() }}</p> }
            @for (estado of grupos(); track estado.estado) {
              <details class="uf" open>
                <summary>
                  <span class="chev" aria-hidden="true"></span><span class="uf__sigla">{{ estado.estado }}</span><span class="uf__nome">{{ estado.nome }}</span>
                  <span class="uf__total">Peças: {{ estado.pecas | number:'1.0-0':'pt-BR' }} <strong>{{ estado.valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong></span>
                </summary>
                @for (cidade of estado.cidades; track cidade.cidade) {
                  <details class="city" open>
                    <summary>
                      <span class="chev" aria-hidden="true"></span><span class="pin" aria-hidden="true">⌖</span>{{ cidade.cidade }}
                      <span class="city__total">· Peças: {{ cidade.pecas | number:'1.0-0':'pt-BR' }} · <strong>{{ cidade.valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong></span>
                    </summary>
                    <table class="orders">
                      <thead><tr><th>Pedido</th><th>Período</th>@if (temAtualizacao()) {<th>Última atualização</th>}<th>Peças</th><th>Total</th><th>Status</th><th class="acoes">Ações</th></tr></thead>
                      <tbody>
                        @for (row of cidade.pedidos; track row.codigo) {
                          <tr [class.has-pontos]="!!row.itens?.length">
                            <td data-label="Pedido"><a class="code" [routerLink]="['/anunciante/campanhas/campanha', item.codigo, 'pedido', row.codigo]">#{{ row.codigo }}</a></td>
                            <td data-label="Período">{{ row.periodo.dataInicio | date:'dd MMM':'':'pt-BR' }} — {{ row.periodo.dataFim | date:'dd MMM':'':'pt-BR' }}</td>
                            @if (temAtualizacao()) { <td data-label="Última atualização">{{ row.ultimaAtualizacao ? (row.ultimaAtualizacao | date:'dd MMM yyyy':'':'pt-BR') : '—' }}</td> }
                            <td data-label="Peças"><span class="cube" aria-hidden="true">⬡</span> {{ row.pecas | number:'1.0-0':'pt-BR' }}</td>
                            <td data-label="Total" class="money-cell">{{ row.valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</td>
                            <td data-label="Status"><span [class]="'pill pill--' + tom(row.status)">{{ row.status }}</span></td>
                            <td class="acoes">
                              <div class="menu">
                                <button type="button" class="kebab" [attr.aria-expanded]="menu() === row.codigo" aria-haspopup="menu"
                                        [attr.aria-label]="'Ações do pedido ' + row.codigo" (click)="alternarMenu(row.codigo, $event)">⋮</button>
                                <div class="menu__list" role="menu" [hidden]="menu() !== row.codigo" (click)="$event.stopPropagation()">
                                  <a role="menuitem" [routerLink]="['/anunciante/campanhas/campanha', item.codigo, 'pedido', row.codigo]">Ver detalhes do pedido</a>
                                  @if (row.itens?.length) {
                                    <a role="menuitem" routerLink="/mapa" [queryParams]="{ campanha: item.codigo, pedido: row.codigo }"
                                       [attr.aria-label]="'Ver no mapa as peças do pedido ' + row.codigo">Ver no mapa</a>
                                  }
                                  @if (row.podeAprovar) {
                                    <button type="button" role="menuitem" [disabled]="aprovando() === row.codigo" (click)="aprovar(item.codigo, row.codigo)">
                                      {{ aprovando() === row.codigo ? 'Aprovando…' : 'Aprovar pedido' }}
                                    </button>
                                  }
                                  @for (pi of row.pedidosInsercao ?? []; track pi) {
                                    <button type="button" role="menuitem" [disabled]="baixandoPi() === pi" [attr.aria-label]="'Baixar PI ' + pi" (click)="baixarPi(item.codigo, pi)">
                                      {{ baixandoPi() === pi ? 'Gerando PDF…' : 'Baixar PI' }}
                                    </button>
                                  }
                                  @if (item.podeRepetirPedido) {
                                    <button type="button" role="menuitem" (click)="menu.set(null); fila.set([row.codigo]); filaTotal.set(1); repetindo.set(row.codigo)">Repetir em outros períodos</button>
                                  }
                                  @if (row.simulacao) { <button type="button" role="menuitem" disabled>Excluir simulação</button> }
                                </div>
                              </div>
                            </td>
                          </tr>
                          @if (row.itens; as pontos) {
                            @if (pontos.length) {
                              <tr class="pontos">
                                <td [attr.colspan]="temAtualizacao() ? 7 : 6">
                                  <details>
                                    <summary>Pontos reservados ({{ pontos.length }})</summary>
                                    <ul [attr.aria-label]="'Pontos reservados no pedido ' + row.codigo">
                                      @for (ponto of pontos; track $index) {
                                        <li>
                                          <div>
                                            <strong>{{ ponto.endereco ?? 'Endereço não informado' }}</strong>
                                            <small>{{ descricaoPonto(ponto) }}</small>
                                          </div>
                                          <span>{{ ponto.valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</span>
                                        </li>
                                      }
                                    </ul>
                                  </details>
                                </td>
                              </tr>
                            }
                          }
                        }
                      </tbody>
                    </table>
                  </details>
                }
              </details>
            } @empty { <p class="empty">Esta campanha ainda não tem pedidos nesta exibidora.</p> }
          }
          @case ('Arte Final') { <app-campaign-art [codigo]="item.codigo" /> }
          @case ('Produção') { <app-campaign-production [codigo]="item.codigo" /> }
          @case ('Checking') { <app-campaign-checking [codigo]="item.codigo" [estado]="item.checking.estado" /> }
          @case ('Financeiro') { <p class="empty">Documentos Financeiros</p> }
        }
        @if (escolhendo()) {
          <div class="modal-backdrop" (click)="escolhendo.set(false)"></div>
          <section class="modal repeat" role="dialog" aria-modal="true" aria-label="Escolher pedidos para repetir">
            <header>
              <h2>Repetir pedidos</h2>
              <button type="button" class="ghost" aria-label="Fechar" (click)="escolhendo.set(false)">✕</button>
            </header>
            <p>Escolha os pedidos. Em seguida, você escolhe os períodos de cada um.</p>
            <div class="repeat__acoes">
              <button type="button" class="ghost" (click)="escolhidos.set(codigosPedidos())">Marcar todos</button>
              <button type="button" class="ghost" (click)="escolhidos.set([])">Limpar</button>
              <span>{{ escolhidos().length }} de {{ item.pedidos.length }}</span>
            </div>
            <ul class="repeat__lista">
              @for (row of item.pedidos; track row.codigo) {
                <li class="repeat__item">
                  <label>
                    <input type="checkbox" [checked]="escolhidos().includes(row.codigo)" (change)="alternarEscolha(row.codigo)"
                           [attr.aria-label]="'Pedido ' + row.codigo" />
                    <span>
                      <strong>#{{ row.codigo }}</strong>
                      <small>{{ row.cidade }}/{{ row.estado }} · {{ row.periodo.dataInicio | date:'dd/MM/yyyy':'UTC' }} – {{ row.periodo.dataFim | date:'dd/MM/yyyy':'UTC' }}</small>
                    </span>
                  </label>
                  <strong>{{ row.valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong>
                </li>
              }
            </ul>
            <footer>
              <button type="button" (click)="escolhendo.set(false)">Cancelar</button>
              <button type="button" class="primary" [disabled]="!escolhidos().length" (click)="repetirEscolhidos()">Continuar</button>
            </footer>
          </section>
        }
        @if (repetindo(); as pedidoRepetir) {
          @if (fila().length > 1) { <p class="sr-only" role="status">Pedido {{ filaPos() }} de {{ filaTotal() }}</p> }
          @for (k of [pedidoRepetir]; track k) {
            <app-campaign-repeat [campanha]="item.codigo" [pedido]="pedidoRepetir" (closed)="fecharRepeticao($event)" />
          }
        }
        @if (editOpen()) {
          <app-campaign-form [campaign]="item" (closed)="editOpen.set(false)" (saved)="editOpen.set(false); carregar()" />
        }
      }
    </article>
  `,
})
export class CampaignDetailPage {
  private readonly api = inject(CampaignsService);
  private readonly codigo = inject(ActivatedRoute).snapshot.paramMap.get('codigo') ?? '';
  readonly campaign = signal<CampaignDetail | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly error = signal('');
  readonly editOpen = signal(false);
  readonly aprovando = signal<string | null>(null);
  readonly baixandoPi = signal<string | null>(null);
  /** VEI-RD-192d: pedido com a janela "Repetir em outros períodos" aberta. */
  readonly repetindo = signal<string | null>(null);
  /** VEI-RD-196f: escolha dos pedidos no botão "Repetir pedidos" e a fila que abre um por vez. */
  readonly escolhendo = signal(false);
  readonly escolhidos = signal<string[]>([]);
  readonly fila = signal<string[]>([]);
  readonly filaTotal = signal(0);
  readonly filaPos = () => this.filaTotal() - this.fila().length + 1;
  private criouPedido = false;
  /** VEI-RD-196: pedido com o menu ⋮ aberto. */
  readonly menu = signal<string | null>(null);
  readonly aviso = signal('');
  readonly erroAprovar = signal('');
  readonly tab = signal('Pedidos');
  readonly tabs = ['Pedidos', 'Arte Final', 'Produção', 'Checking', 'Financeiro'];
  readonly label = (status: CampaignStatus) => CAMPAIGN_STATUS_LABEL[status] ?? status;
  readonly tom = tomStatusPedido;
  readonly grupos = () => agruparPedidos(this.campaign()?.pedidos ?? []);
  readonly simulacoes = (item: CampaignDetail) => valorSimulacoes(item.pedidos);
  /** A coluna "Última atualização" só aparece quando o BFF mandar a data. */
  readonly temAtualizacao = () => (this.campaign()?.pedidos ?? []).some(row => !!row.ultimaAtualizacao);
  readonly percentual = (valor: number, total: number) => total ? Math.min(100, (valor / total) * 100) : 0;
  /** VEI-SUP-79: bairro, referência, suporte e código, sem os que vierem vazios. */
  readonly descricaoPonto = (ponto: CampaignOrderItem) =>
    [ponto.bairro, ponto.referencia, ponto.suporte, ponto.codigo].filter(Boolean).join(' · ');
  readonly voltarParams = () => this.campaign() ? { clienteId: this.campaign()!.anunciante.id } : {};
  readonly counters = (item: CampaignDetail) => [
    { label: 'Total de Peças', value: item.totalPecas, tom: 'grafite' },
    { label: 'Confirmadas', value: item.pecasConfirmadas, tom: 'verde' },
    { label: 'Pendentes', value: item.pecasPendentes, tom: 'dourado' },
    { label: 'Publicadas', value: item.pecasPublicadas, tom: 'vinho' },
  ];

  constructor() { this.carregar(); }

  @HostListener('document:click') fecharMenu() { this.menu.set(null); }
  @HostListener('document:keydown.escape') fecharMenuEsc() { this.menu.set(null); }
  alternarMenu(codigo: string, event: Event) {
    event.stopPropagation();
    this.menu.update(atual => atual === codigo ? null : codigo);
  }

  /** VEI-SUP-60: aprovar gera o pedido de inserção para a exibidora. */
  aprovar(campanha: string, pedido: string) {
    this.menu.set(null);
    if (!confirm(`Aprovar o pedido ${pedido}? A exibidora recebe o pedido de inserção.`)) return;
    this.aprovando.set(pedido);
    this.aviso.set('');
    this.erroAprovar.set('');
    this.api.approveOrder(campanha, pedido).subscribe({
      next: () => {
        this.aprovando.set(null);
        this.aviso.set(`Pedido ${pedido} aprovado. A exibidora já recebeu o pedido de inserção.`);
        this.carregar();
      },
      error: err => {
        this.aprovando.set(null);
        this.erroAprovar.set(mensagensDoServidor(err, 'Não foi possível aprovar o pedido.')[0]);
      },
    });
  }

  /** VEI-RD-190: baixa o PDF do PI pelo BFF (blob, porque a chamada leva o token da sessão). */
  baixarPi(campanha: string, pi: string) {
    this.menu.set(null);
    this.baixandoPi.set(pi);
    this.erroAprovar.set('');
    this.api.piPdf(campanha, pi).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${pi}.pdf`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url));
        this.baixandoPi.set(null);
      },
      error: err => {
        this.baixandoPi.set(null);
        this.erroAprovar.set(mensagensDoServidor(err, 'Não foi possível baixar o PI.')[0]);
      },
    });
  }

  carregar() {
    this.loading.set(true);
    this.api.detail(this.codigo).subscribe({
      next: item => { this.campaign.set(item); this.loading.set(false); },
      error: err => {
        this.campaign.set(null);
        this.notFound.set(err?.status === 404);
        this.error.set(mensagensDoServidor(err, 'Não foi possível carregar a campanha.')[0]);
        this.loading.set(false);
      },
    });
  }

  codigosPedidos() { return (this.campaign()?.pedidos ?? []).map(p => p.codigo); }

  abrirEscolha() { this.escolhidos.set([]); this.escolhendo.set(true); }

  alternarEscolha(codigo: string) {
    this.escolhidos.update(s => s.includes(codigo) ? s.filter(c => c !== codigo) : [...s, codigo]);
  }

  /** Os escolhidos entram na ordem da lista e abrem a janela de repetição um depois do outro. */
  repetirEscolhidos() {
    const fila = this.codigosPedidos().filter(c => this.escolhidos().includes(c));
    if (!fila.length) return;
    this.escolhendo.set(false);
    this.criouPedido = false;
    this.fila.set(fila);
    this.filaTotal.set(fila.length);
    this.repetindo.set(fila[0]);
  }

  fecharRepeticao(criou: boolean) {
    this.criouPedido ||= criou;
    const resto = this.fila().slice(1);
    this.fila.set(resto);
    this.repetindo.set(resto[0] ?? null);
    if (!resto.length) {
      this.filaTotal.set(0);
      if (this.criouPedido) this.carregar();
      this.criouPedido = false;
    }
  }
}
