import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnunciantesService, Representacao } from '../../core/anunciantes/anunciantes.service';
import { AppClients, mensagensDoServidor } from './campaign.models';
import { CampaignsService } from './campaigns.service';
import { KYC_OPCOES, KycFiltro, VINCULO_OPCOES, VinculoFiltro, filtrarCards, montarCards } from './gateway-cards';

/**
 * VEI-RD-67b e VEI-RD-194: gateway "Selecione o Anunciante" no visual do Figma. Clientes com
 * vínculo vigente e, para a agência, os pedidos de representação que pedem ação (VEI-RD-67j),
 * cada um com o status e o próximo passo.
 */
@Component({
  selector: 'app-clients-gateway',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./campaigns.scss', './clients-gateway.scss'],
  template: `
    <section class="gateway">
      <header class="gateway__head">
        <div>
          <span class="eyebrow">Minhas Campanhas</span>
          <h1>Selecione o Anunciante</h1>
          <p>Escolha uma empresa para visualizar e gerenciar suas campanhas OOH.</p>
        </div>
        <div class="gateway__actions">
          @if (data()?.podeAdicionarAnunciante) { <a class="add" routerLink="/anunciante/clientes/novo"><span aria-hidden="true">+</span> Adicionar anunciante</a> }
          <div class="view-toggle" role="group" aria-label="Visualização">
            <button type="button" [class.is-active]="view() === 'cards'" [attr.aria-pressed]="view() === 'cards'" (click)="view.set('cards')">▦ Cards</button>
            <button type="button" [class.is-active]="view() === 'lista'" [attr.aria-pressed]="view() === 'lista'" (click)="view.set('lista')">☰ Lista</button>
          </div>
        </div>
      </header>
      <div class="gateway__filters">
        <label class="search-box"><span class="sr-only">Buscar por nome, razão social ou CNPJ</span>
          <span aria-hidden="true">⌕</span>
          <input type="search" placeholder="Buscar por nome, razão social ou CNPJ" [value]="query()" (input)="query.set($any($event.target).value)" />
        </label>
        <label><span class="sr-only">Status do KYC</span>
          <select [value]="kyc()" (change)="kyc.set($any($event.target).value)">
            <option value="">Status do KYC</option>
            @for (o of kycOpcoes; track o.valor) { <option [value]="o.valor">{{ o.texto }}</option> }
          </select>
        </label>
        <label><span class="sr-only">Status do vínculo</span>
          <select [value]="vinculo()" (change)="vinculo.set($any($event.target).value)">
            <option value="">Status do vínculo</option>
            @for (o of vinculoOpcoes; track o.valor) { <option [value]="o.valor">{{ o.texto }}</option> }
          </select>
        </label>
      </div>
      @if (loading()) { <p>Carregando anunciantes…</p> }
      @else if (error()) { <p class="campaigns__error">{{ error() }}</p> }
      @else if (!cards().length) {
        <p class="empty">Nenhum anunciante na sua carteira.@if (data()?.podeAdicionarAnunciante) { Use "Adicionar anunciante" para pedir a representação de um cliente.}</p>
      } @else if (!rows().length) { <p class="empty">Nenhum anunciante encontrado com esses filtros.</p> }
      @else {
        <ul [class]="view() === 'cards' ? 'gw-cards' : 'gw-list'">
          @for (card of rows(); track card.chave) {
            <li class="gw-card">
              @if (card.detalhe) { <a class="gw-card__edit" [routerLink]="card.detalhe" [attr.aria-label]="'Detalhes de ' + card.nome" title="Detalhes do anunciante">✎</a> }
              <div class="gw-card__top">
                <div class="gw-card__logo" aria-hidden="true">
                  @if (card.logoUrl && !semLogo().has(card.chave)) { <img [src]="card.logoUrl" alt="" (error)="marcarSemLogo(card.chave)" /> } @else { ▦ }
                </div>
                <div class="gw-card__id">
                  <h2>{{ card.nome }}</h2>
                  @if (card.cnpj) { <p>CNPJ: {{ card.cnpj }}</p> }
                  <span [class]="'tag tag--' + card.selo.tom">{{ card.selo.texto }}</span>
                </div>
              </div>
              <div class="gw-card__foot">
                <p>{{ card.rodape }}</p>
                @if (card.acao; as acao) {
                  <a [class]="acao.primaria ? 'cta cta--primary' : 'cta'" [routerLink]="acao.link" [queryParams]="acao.queryParams ?? null"
                     [attr.aria-label]="acao.texto + ' — ' + card.nome">{{ acao.texto }}</a>
                }
              </div>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class ClientsGatewayPage {
  readonly data = signal<AppClients | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly query = signal('');
  readonly kyc = signal<KycFiltro | ''>('');
  readonly vinculo = signal<VinculoFiltro | ''>('');
  readonly view = signal<'cards' | 'lista'>('cards');
  readonly kycOpcoes = KYC_OPCOES;
  readonly vinculoOpcoes = VINCULO_OPCOES;
  /** Pedidos de representação da agência (VEI-RD-67j); vazio para quem não adiciona anunciante. */
  readonly pedidos = signal<Representacao[]>([]);
  readonly cards = computed(() => montarCards(this.data()?.clientes ?? [], this.pedidos()));
  readonly rows = computed(() => filtrarCards(this.cards(), this.query(), this.kyc(), this.vinculo()));
  readonly semLogo = signal(new Set<string>());
  private readonly anunciantes = inject(AnunciantesService);

  marcarSemLogo(chave: string) { this.semLogo.update(atual => new Set(atual).add(chave)); }

  constructor() {
    inject(CampaignsService).clients().subscribe({
      next: data => {
        this.data.set(data);
        this.loading.set(false);
        if (data.podeAdicionarAnunciante) this.anunciantes.listar().subscribe({
          next: itens => this.pedidos.set(itens),
          error: () => undefined,
        });
      },
      error: err => { this.error.set(mensagensDoServidor(err, 'Não foi possível carregar seus anunciantes.')[0]); this.loading.set(false); },
    });
  }
}
