import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { OrderDetail, OrderDetailItem, mensagensDoServidor, percentual } from './campaign.models';
import { CampaignsService } from './campaigns.service';

const STATUS_ITEM: Record<string, string> = {
  Indisponivel: 'Indisponível', Solicitado: 'Solicitado', Reservado: 'Reservado', Confirmado: 'Confirmado',
  CheckingRecebido: 'Checking recebido', CheckingAprovado: 'Publicado', Simulacao: 'Simulação', SimulacaoAprovado: 'Simulação aprovada',
};

/**
 * Pedido Detalhe (VEI-RD-69a/b/e, PRD §4.5.4): cabeçalho, os quatro valores em R$, a
 * execução (barra empilhada Confirmadas × Em aberto e medidor separado de Publicadas) e a
 * tabela de itens com foto ampliável. As ações (Assinar PI, Enviar para Aprovação, Aprovar
 * Simulação) ficam para o RD-69c/d, que dependem de decisão do PRD e do Figma.
 */
@Component({
  selector: 'app-order-detail-page',
  imports: [RouterLink, CurrencyPipe, DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./campaigns.scss', './order-detail.scss'],
  template: `
    <section class="campaigns order">
      <a class="back" [routerLink]="['/anunciante/campanhas/campanha', campanha]">← Voltar para a campanha</a>

      @if (erro()) { <p class="campaigns__error" role="alert">{{ erro() }}</p> }
      @if (loading()) { <p>Carregando pedido…</p> }

      @if (pedido(); as p) {
        <header class="order__head">
          <h1>Pedido #{{ p.codigo }} <span class="badge" [class.badge--sim]="p.simulacao">{{ p.status }}</span></h1>
          <dl class="order__meta">
            <div><dt>Anunciante</dt><dd>{{ p.anunciante }}</dd></div>
            <div><dt>Campanha</dt><dd>{{ p.campanha.nome }}</dd></div>
            <div><dt>Cidade</dt><dd>{{ p.cidade }} - {{ p.estado }}</dd></div>
            <div><dt>Período</dt><dd>{{ p.periodo.dataInicio | date:'dd/MM/yyyy' }} a {{ p.periodo.dataFim | date:'dd/MM/yyyy' }} ({{ p.periodo.codigo }})</dd></div>
          </dl>
        </header>

        <div class="money">
          <p class="money--grafite">
            <span>Valor Total de Tabela</span>
            <strong>{{ p.financeiro.valorTabela | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong>
            <small>Desc. negociado {{ p.financeiro.descontoNegociadoPercentual | number:'1.0-2':'pt-BR' }}% · {{ p.financeiro.descontoNegociado | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</small>
          </p>
          <p class="money--vinho">
            <span>Total Bruto</span>
            <strong>{{ p.financeiro.valorBruto | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong>
            <small>Tabela − Desconto</small>
          </p>
          <p class="money--dourado">
            <span>Comissão de Agência</span>
            <strong>{{ p.financeiro.comissaoAgencia | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong>
            <small>{{ p.financeiro.comissaoAgenciaPercentual | number:'1.0-2':'pt-BR' }}% sobre o bruto</small>
          </p>
          <p class="money--verde">
            <span>Valor Líq. Veiculação</span>
            <strong>{{ p.financeiro.valorLiquidoVeiculacao | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong>
            <small>Bruto − Comissão</small>
          </p>
        </div>

        <section class="execucao" aria-label="Execução do pedido">
          <p class="execucao__budget"><span>Budget</span> <strong>{{ p.execucao.budget | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong></p>
          <div class="execucao__barra" role="img" [attr.aria-label]="'Confirmadas ' + pct().confirmadas + '%, em aberto ' + pct().emAberto + '%'">
            @if (pct().confirmadas > 0) {
              <span class="seg seg--confirmadas" [style.width.%]="pct().confirmadas">Confirmadas {{ pct().confirmadas | number:'1.0-1':'pt-BR' }}% · {{ p.execucao.confirmadas.valor | currency:'BRL':'symbol':'1.0-0':'pt-BR' }}</span>
            }
            @if (pct().emAberto > 0) {
              <span class="seg seg--aberto" [style.width.%]="pct().emAberto">Em aberto {{ pct().emAberto | number:'1.0-1':'pt-BR' }}% · {{ p.execucao.emAberto.valor | currency:'BRL':'symbol':'1.0-0':'pt-BR' }}</span>
            }
          </div>
          <label class="execucao__publicadas">
            Publicadas: {{ p.execucao.publicadas.pecas }} de {{ p.itens.length }} peças ({{ pct().publicadas | number:'1.0-1':'pt-BR' }}%)
            <meter min="0" max="100" [value]="pct().publicadas"></meter>
          </label>
          <button type="button" class="link" (click)="verTabela.set(!verTabela())" [attr.aria-expanded]="verTabela()">
            {{ verTabela() ? 'Ocultar tabela' : 'Ver em tabela' }}
          </button>
          @if (verTabela()) {
            <table class="execucao__tabela">
              <thead><tr><th>Situação</th><th>Peças</th><th>Valor</th><th>%</th></tr></thead>
              <tbody>
                <tr><td>Confirmadas</td><td>{{ p.execucao.confirmadas.pecas }}</td><td>{{ p.execucao.confirmadas.valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</td><td>{{ pct().confirmadas | number:'1.0-1':'pt-BR' }}%</td></tr>
                <tr><td>Em aberto</td><td>{{ p.execucao.emAberto.pecas }}</td><td>{{ p.execucao.emAberto.valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</td><td>{{ pct().emAberto | number:'1.0-1':'pt-BR' }}%</td></tr>
                <tr><td>Publicadas</td><td>{{ p.execucao.publicadas.pecas }}</td><td>{{ p.execucao.publicadas.valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</td><td>{{ pct().publicadas | number:'1.0-1':'pt-BR' }}%</td></tr>
              </tbody>
            </table>
          }
        </section>

        <table class="order__itens">
          <thead><tr><th>Peça</th><th>Período</th><th class="num">Valor de Tabela</th><th class="num">Desconto</th><th class="num">Valor Bruto</th><th>Status</th></tr></thead>
          <tbody>
            @for (item of p.itens; track item.codigo) {
              <tr>
                <td data-label="Peça" class="peca">
                  @if (item.temFoto && !semFoto().has(item.codigo)) {
                    <button type="button" class="thumb" (click)="ampliar.set(item)" [attr.aria-label]="'Ampliar foto da peça ' + item.codigo">
                      <img [src]="foto(item)" [alt]="'Peça ' + item.codigo" (error)="marcarSemFoto(item.codigo)" />
                    </button>
                  } @else { <span class="thumb thumb--vazio">Sem foto</span> }
                  <span><strong>{{ item.codigo }}</strong><small>{{ item.endereco }}@if (item.bairro) { · {{ item.bairro }} }@if (item.suporte) { · {{ item.suporte }} }</small></span>
                </td>
                <td data-label="Período">{{ item.periodo }}</td>
                <td data-label="Valor de Tabela" class="num">{{ item.valorTabela | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</td>
                <td data-label="Desconto" class="num">{{ item.desconto | currency:'BRL':'symbol':'1.2-2':'pt-BR' }} ({{ item.descontoPercentual | number:'1.0-2':'pt-BR' }}%)</td>
                <td data-label="Valor Bruto" class="num">{{ item.valorBruto | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</td>
                <td data-label="Status"><span class="badge">{{ statusItem(item.status) }}</span></td>
              </tr>
            }
          </tbody>
        </table>

        @if (ampliar(); as item) {
          <div class="lightbox" role="dialog" aria-modal="true" [attr.aria-label]="'Foto da peça ' + item.codigo" (click)="ampliar.set(null)" (keydown.escape)="ampliar.set(null)" tabindex="-1">
            <img [src]="foto(item)" [alt]="'Peça ' + item.codigo" />
            <button type="button" (click)="ampliar.set(null)">Fechar</button>
          </div>
        }
      }
    </section>
  `,
})
export class OrderDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(CampaignsService);

  readonly campanha = this.route.snapshot.paramMap.get('codigo') ?? '';
  readonly codigoPedido = this.route.snapshot.paramMap.get('pedido') ?? '';
  readonly pedido = signal<OrderDetail | null>(null);
  readonly loading = signal(true);
  readonly erro = signal('');
  readonly verTabela = signal(false);
  readonly ampliar = signal<OrderDetailItem | null>(null);
  readonly semFoto = signal(new Set<string>());

  readonly pct = computed(() => {
    const pedido = this.pedido();
    if (!pedido) return { confirmadas: 0, emAberto: 0, publicadas: 0 };
    const e = pedido.execucao;
    const confirmadas = percentual(e.confirmadas.valor, e.budget);
    return {
      confirmadas,
      emAberto: e.budget > 0 ? Math.round((100 - confirmadas) * 10) / 10 : 0,
      // O texto é "X de Y peças (Z%)": conta peças, não valor.
      publicadas: percentual(e.publicadas.pecas, pedido.itens.length),
    };
  });

  constructor() {
    this.service.order(this.campanha, this.codigoPedido).subscribe({
      next: (p) => { this.pedido.set(p); this.loading.set(false); },
      error: (e) => {
        this.erro.set(mensagensDoServidor(e, 'Não foi possível carregar o pedido.')[0]);
        this.loading.set(false);
      },
    });
  }

  /** Rótulos do StatusPedidoItemEnum do Core (o BFF manda o nome do enum). */
  statusItem(status: string): string {
    return STATUS_ITEM[status] ?? status;
  }

  foto(item: OrderDetailItem): string {
    return `${environment.bffUrl}/app/inventory/${encodeURIComponent(item.codigo)}/photo`;
  }

  marcarSemFoto(codigo: string): void {
    this.semFoto.update((s) => new Set(s).add(codigo));
  }
}
