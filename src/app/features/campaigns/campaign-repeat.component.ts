import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { RepeatOptions, RepeatQuotes, RepeatResult, mensagensDoServidor, periodosDisponiveis } from './campaign.models';
import { CampaignsService } from './campaigns.service';

type Etapa = 'escolher' | 'revisar' | 'resultado';

/**
 * VEI-RD-192d: janela "Repetir em outros períodos". O BFF decide disponibilidade,
 * preço e bloqueio; aqui só a escolha, o resumo e o resultado por período.
 */
@Component({
  selector: 'app-campaign-repeat',
  imports: [CurrencyPipe, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./campaigns.scss', './campaign-repeat.scss'],
  template: `
    <div class="modal-backdrop" (click)="fechar()"></div>
    <section class="modal repeat" role="dialog" aria-modal="true" aria-label="Repetir em outros períodos">
      <header>
        <h2>Repetir em outros períodos</h2>
        <button type="button" class="ghost" aria-label="Fechar" (click)="fechar()">✕</button>
      </header>
      <p>Pedido {{ pedido() }}@if (opcoes(); as o) { · {{ o.pecas.length }} ponto(s): {{ o.pecas.join(', ') }}}</p>
      @if (erro()) { <p class="server-errors" role="alert">{{ erro() }}</p> }
      @if (carregando()) { <p>Carregando…</p> }

      @switch (etapa()) {
        @case ('escolher') {
          @if (opcoes(); as o) {
            @if (o.periodos.length) {
              <div class="repeat__acoes">
                <button type="button" class="ghost" (click)="marcarDisponiveis()">Marcar todos os disponíveis</button>
                <button type="button" class="ghost" (click)="selecionados.set([])">Limpar</button>
                <span>{{ selecionados().length }} de até {{ o.maximoPeriodos }}</span>
              </div>
              <ul class="repeat__lista">
                @for (p of o.periodos; track p.codigo) {
                  <li [class]="'repeat__item repeat__item--' + p.situacao">
                    <label>
                      <input type="checkbox" [checked]="marcado(p.codigo)" [disabled]="p.situacao === 'bloqueado' || (!marcado(p.codigo) && cheio())"
                        (change)="alternar(p.codigo)" [attr.aria-label]="'Período ' + p.codigo" />
                      <span>
                        <strong>{{ p.dataInicio | date:'dd/MM/yyyy':'UTC' }} – {{ p.dataFim | date:'dd/MM/yyyy':'UTC' }}</strong>
                        <small>{{ p.codigo }}</small>
                      </span>
                    </label>
                    <span class="repeat__info">
                      @switch (p.situacao) {
                        @case ('bloqueado') { <em>{{ p.motivo }}</em> }
                        @case ('parcial') {
                          <em>{{ p.pecasLivres }} livre(s). Indisponível: {{ p.pecasIndisponiveis.join(', ') }}</em>
                          <strong>{{ p.valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong>
                        }
                        @default { <strong>{{ p.valor | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong> }
                      }
                      @if (p.substituiSimulacao) { <small>Substitui a simulação deste período</small> }
                    </span>
                  </li>
                }
              </ul>
            } @else { <p class="empty">Não há períodos futuros para repetir este pedido.</p> }
          }
          <footer>
            <button type="button" (click)="fechar()">Cancelar</button>
            <button type="button" class="primary" [disabled]="!selecionados().length || carregando()" (click)="revisar()">Revisar</button>
          </footer>
        }
        @case ('revisar') {
          @if (cotacao(); as c) {
            <ul class="repeat__lista">
              @for (q of c.cotacoes; track q.quoteId) {
                <li class="repeat__item">
                  <span><strong>{{ q.dataInicio | date:'dd/MM/yyyy':'UTC' }} – {{ q.dataFim | date:'dd/MM/yyyy':'UTC' }}</strong>
                    <small>{{ q.periodo }} · {{ q.pecas }} ponto(s)@if (q.pecasIndisponiveis.length) { · sem {{ q.pecasIndisponiveis.join(', ') }}}</small></span>
                  <strong>{{ q.total | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong>
                </li>
              }
              @for (f of c.falhas; track f.periodo) {
                <li class="repeat__item repeat__item--bloqueado"><span><strong>{{ f.periodo }}</strong><small>{{ f.motivo }}</small></span><em>Fora</em></li>
              }
            </ul>
            <p class="repeat__total">{{ c.cotacoes.length }} período(s) · Total {{ c.total | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</p>
            @if (c.novaDataFimCampanha) {
              <p class="repeat__aviso" role="note">A data final da campanha passa de {{ c.dataFimCampanha | date:'dd/MM/yyyy':'UTC' }}
                para {{ c.novaDataFimCampanha | date:'dd/MM/yyyy':'UTC' }}.</p>
            }
            <label><input type="checkbox" [checked]="termos()" (change)="termos.set(!termos())" /> Li e aceito os termos de contratação.</label>
            <footer>
              <button type="button" (click)="etapa.set('escolher')">Voltar</button>
              <button type="button" class="primary" [disabled]="!c.cotacoes.length || !termos() || carregando()" (click)="confirmar()">
                {{ carregando() ? 'Enviando…' : 'Confirmar ' + c.cotacoes.length + ' pedido(s)' }}
              </button>
            </footer>
          }
        }
        @case ('resultado') {
          @if (resultado(); as r) {
            <p class="campaigns__ok" role="status">{{ r.confirmados }} de {{ r.resultados.length }} período(s) confirmado(s).
              Total {{ r.total | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}.</p>
            <ul class="repeat__lista">
              @for (x of r.resultados; track x.quoteId) {
                <li [class]="'repeat__item' + (x.confirmado ? '' : ' repeat__item--bloqueado')">
                  <span><strong>{{ x.periodo }}</strong>
                    <small>{{ x.confirmado ? 'Pedido ' + x.pedidos.join(', ') + ' (aguarda a exibidora)' : x.motivo }}</small></span>
                  <strong>{{ x.confirmado ? (x.total | currency:'BRL':'symbol':'1.2-2':'pt-BR') : 'Falhou' }}</strong>
                </li>
              }
            </ul>
            <footer><button type="button" class="primary" (click)="fechar()">Fechar</button></footer>
          }
        }
      }
    </section>
  `,
})
export class CampaignRepeatComponent implements OnInit {
  private readonly api = inject(CampaignsService);
  readonly campanha = input.required<string>();
  readonly pedido = input.required<string>();
  /** `true` quando algum pedido foi criado: o detalhe precisa recarregar. */
  readonly closed = output<boolean>();

  readonly etapa = signal<Etapa>('escolher');
  readonly opcoes = signal<RepeatOptions | null>(null);
  readonly selecionados = signal<string[]>([]);
  readonly cotacao = signal<RepeatQuotes | null>(null);
  readonly resultado = signal<RepeatResult | null>(null);
  readonly termos = signal(false);
  readonly carregando = signal(false);
  readonly erro = signal('');
  readonly cheio = computed(() => this.selecionados().length >= (this.opcoes()?.maximoPeriodos ?? 26));
  /** Uma chave por cotação confirmada; reenviar a mesma não duplica pedido. */
  private idempotencyKey = '';

  ngOnInit() {
    this.carregando.set(true);
    this.api.repeatOptions(this.campanha(), this.pedido()).subscribe({
      next: o => { this.opcoes.set(o); this.carregando.set(false); },
      error: err => this.falhar(err, 'Não foi possível consultar os períodos.'),
    });
  }

  marcado(codigo: string) { return this.selecionados().includes(codigo); }

  alternar(codigo: string) {
    this.selecionados.update(s => s.includes(codigo) ? s.filter(c => c !== codigo) : [...s, codigo]);
  }

  marcarDisponiveis() {
    const o = this.opcoes();
    if (o) this.selecionados.set(periodosDisponiveis(o.periodos, o.maximoPeriodos));
  }

  revisar() {
    this.carregando.set(true);
    this.erro.set('');
    this.termos.set(false);
    this.api.repeatQuote(this.campanha(), this.pedido(), this.selecionados()).subscribe({
      next: c => {
        this.cotacao.set(c);
        this.idempotencyKey = crypto.randomUUID();
        this.etapa.set('revisar');
        this.carregando.set(false);
      },
      error: err => this.falhar(err, 'Não foi possível cotar os períodos.'),
    });
  }

  confirmar() {
    const c = this.cotacao();
    if (!c?.cotacoes.length || !this.termos()) return;
    this.carregando.set(true);
    this.erro.set('');
    this.api.repeatConfirm(this.campanha(), this.pedido(), c.cotacoes.map(q => q.quoteId), this.idempotencyKey).subscribe({
      next: r => { this.resultado.set(r); this.etapa.set('resultado'); this.carregando.set(false); },
      // A chave fica: tentar de novo não cria pedido em dobro.
      error: err => this.falhar(err, 'Não foi possível confirmar. Tente novamente.'),
    });
  }

  fechar() { this.closed.emit((this.resultado()?.confirmados ?? 0) > 0); }

  private falhar(err: unknown, fallback: string) {
    this.carregando.set(false);
    this.erro.set(mensagensDoServidor(err, fallback)[0]);
  }
}
