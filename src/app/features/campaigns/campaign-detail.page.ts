import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CAMPAIGN_STATUS_LABEL, CampaignDetail, CampaignOrderItem, CampaignOrderRow, CampaignStatus, mensagensDoServidor } from './campaign.models';
import { CampaignFormComponent } from './campaign-form.component';
import { CampaignArtComponent } from './campaign-art.component';
import { CampaignProductionComponent } from './campaign-production.component';
import { CampaignRepeatComponent } from './campaign-repeat.component';
import { CampaignsService } from './campaigns.service';

/** Pedidos agrupados Estado → Cidade, na ordem que o BFF já devolve. */
export function agruparPedidos(rows: CampaignOrderRow[]) {
  const estados = new Map<string, Map<string, CampaignOrderRow[]>>();
  for (const row of rows) {
    const cidades = estados.get(row.estado) ?? new Map<string, CampaignOrderRow[]>();
    cidades.set(row.cidade, [...(cidades.get(row.cidade) ?? []), row]);
    estados.set(row.estado, cidades);
  }
  return [...estados].map(([estado, cidades]) => ({ estado, cidades: [...cidades].map(([cidade, pedidos]) => ({ cidade, pedidos })) }));
}

/** VEI-RD-45b/c/d/g: detalhe da campanha. Valores e permissões vêm prontos do BFF. */
@Component({
  selector: 'app-campaign-detail',
  imports: [RouterLink, CurrencyPipe, DecimalPipe, DatePipe, CampaignFormComponent, CampaignProductionComponent, CampaignArtComponent, CampaignRepeatComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './campaigns.scss',
  template: `
    <article class="detail">
      <a routerLink="/anunciante/campanhas" [queryParams]="voltarParams()">← Voltar</a>
      @if (loading()) { <p>Carregando campanha…</p> }
      @else if (notFound()) {
        <div class="empty"><h1>Campanha não encontrada</h1><p>Ela não existe ou não está na sua carteira.</p></div>
      } @else if (error()) { <p class="campaigns__error">{{ error() }}</p> }
      @if (campaign(); as item) {
        <header class="detail__head">
          <div>
            <h1>{{ item.nome }} <span [class]="'badge badge--' + item.status">{{ label(item.status) }}</span></h1>
            <p>{{ item.anunciante.nome }} · {{ item.codigo }} · {{ item.dataInicio | date:'dd/MM/yyyy' }} – {{ item.dataFim | date:'dd/MM/yyyy' }}</p>
          </div>
          <div class="detail__actions">
            @if (item.podeEditar) { <button type="button" class="primary" (click)="editOpen.set(true)">Editar Campanha</button> }
            @if (item.podeVerRelatorio) { <button type="button" disabled>Relatório de Locais</button> }
            <!-- VEI-RD-193: o mapa não depende do relatório; o BFF ainda manda podeVerRelatorio = false. -->
            @if (item.totalPecas) { <a class="button-link" routerLink="/mapa" [queryParams]="{ campanha: item.codigo }">Ver no Mapa</a> }
          </div>
        </header>
        <section class="money" aria-label="Valores da campanha nesta exibidora">
          <p class="money--grafite"><span>Budget total</span><strong>{{ item.budgetTotal | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong></p>
          <p class="money--verde"><span>Pedidos confirmados</span><strong>{{ item.pedidosConfirmados | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong></p>
          <p class="money--vinho"><span>Pedidos pendentes</span><strong>{{ item.pedidosPendentes | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong></p>
          <p class="money--dourado" title="Verba menos os pedidos confirmados e pendentes nesta exibidora"><span>Verba disponível</span>
            <strong>{{ item.verbaDisponivel === null ? '—' : (item.verbaDisponivel | currency:'BRL':'symbol':'1.2-2':'pt-BR') }}</strong></p>
        </section>
        <section class="counts">
          @for (counter of counters(item); track counter.label) {
            <p><span>{{ counter.label }}</span><strong>{{ counter.value | number:'1.0-0':'pt-BR' }}</strong>
              <progress [value]="counter.value" [max]="item.totalPecas || 1"></progress></p>
          }
        </section>
        <nav class="tabs" role="tablist">
          @for (name of tabs; track name) {
            <button type="button" role="tab" [attr.aria-selected]="tab() === name" [class.is-active]="tab() === name" (click)="tab.set(name)">{{ name }}</button>
          }
        </nav>
        @switch (tab()) {
          @case ('Pedidos') {
            @if (aviso()) { <p class="campaigns__ok" role="status">{{ aviso() }}</p> }
            @if (erroAprovar()) { <p class="campaigns__error" role="alert">{{ erroAprovar() }}</p> }
            @for (estado of grupos(); track estado.estado) {
              <details open>
                <summary>{{ estado.estado }}</summary>
                @for (cidade of estado.cidades; track cidade.cidade) {
                  <details open>
                    <summary>{{ cidade.cidade }}</summary>
                    <table>
                      <thead><tr><th>Pedido</th><th>Período</th><th>Status</th><th>Peças</th><th>Valor</th><th></th></tr></thead>
                      <tbody>
                        @for (row of cidade.pedidos; track row.codigo) {
                          <tr>
                            <td><a class="link" [routerLink]="['/anunciante/campanhas/campanha', item.codigo, 'pedido', row.codigo]">{{ row.codigo }}</a></td>
                            <td>{{ row.periodo.dataInicio | date:'dd/MM/yyyy' }} – {{ row.periodo.dataFim | date:'dd/MM/yyyy' }}</td>
                            <td>{{ row.status }}</td>
                            <td>{{ row.pecas | number:'1.0-0':'pt-BR' }}</td>
                            <td>{{ row.valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</td>
                            <td>
                              @if (row.podeAprovar) {
                                <button type="button" class="primary" [disabled]="aprovando() === row.codigo" (click)="aprovar(item.codigo, row.codigo)">
                                  {{ aprovando() === row.codigo ? 'Aprovando…' : 'Aprovar pedido' }}
                                </button>
                              }
                              @for (pi of row.pedidosInsercao ?? []; track pi) {
                                <button type="button" [disabled]="baixandoPi() === pi" [attr.aria-label]="'Baixar PI ' + pi" (click)="baixarPi(item.codigo, pi)">
                                  {{ baixandoPi() === pi ? 'Gerando PDF…' : 'Baixar PI' }}
                                </button>
                              }
                              @if (row.itens?.length) {
                                <a class="button-link" routerLink="/mapa" [queryParams]="{ campanha: item.codigo, pedido: row.codigo }"
                                   [attr.aria-label]="'Ver no mapa as peças do pedido ' + row.codigo">Ver no mapa</a>
                              }
                              @if (item.podeRepetirPedido) {
                                <button type="button" (click)="repetindo.set(row.codigo)">Repetir em outros períodos</button>
                              }
                              @if (row.simulacao) { <button type="button" disabled>Excluir simulação</button> }
                            </td>
                          </tr>
                          @if (row.itens; as pontos) {
                            @if (pontos.length) {
                              <tr class="pontos">
                                <td colspan="6">
                                  <details open>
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
          @case ('Checking') {
            @switch (item.checking.estado) {
              @case ('indisponivel') { <p class="empty">O checking fica disponível quando a campanha entra em exibição.</p> }
              @case ('parcial') { <p>Campanha em checking.</p> <button type="button" disabled>Ver Checking</button> }
              @case ('concluido') { <p>Campanha veiculada.</p> <button type="button" disabled>Baixar PDF</button> }
            }
          }
          @case ('Financeiro') { <p class="empty">Documentos Financeiros</p> }
        }
        @if (repetindo(); as pedidoRepetir) {
          <app-campaign-repeat [campanha]="item.codigo" [pedido]="pedidoRepetir" (closed)="repetindo.set(null); $event && carregar()" />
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
  readonly aviso = signal('');
  readonly erroAprovar = signal('');
  readonly tab = signal('Pedidos');
  readonly tabs = ['Pedidos', 'Arte Final', 'Produção', 'Checking', 'Financeiro'];
  readonly label = (status: CampaignStatus) => CAMPAIGN_STATUS_LABEL[status] ?? status;
  readonly grupos = () => agruparPedidos(this.campaign()?.pedidos ?? []);
  /** VEI-SUP-79: bairro, referência, suporte e código, sem os que vierem vazios. */
  readonly descricaoPonto = (ponto: CampaignOrderItem) =>
    [ponto.bairro, ponto.referencia, ponto.suporte, ponto.codigo].filter(Boolean).join(' · ');
  readonly voltarParams = () => this.campaign() ? { clienteId: this.campaign()!.anunciante.id } : {};
  readonly counters = (item: CampaignDetail) => [
    { label: 'Total de peças', value: item.totalPecas },
    { label: 'Confirmadas', value: item.pecasConfirmadas },
    { label: 'Pendentes', value: item.pecasPendentes },
    { label: 'Publicadas', value: item.pecasPublicadas },
  ];

  constructor() { this.carregar(); }

  /** VEI-SUP-60: aprovar gera o pedido de inserção para a exibidora. */
  aprovar(campanha: string, pedido: string) {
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
}
