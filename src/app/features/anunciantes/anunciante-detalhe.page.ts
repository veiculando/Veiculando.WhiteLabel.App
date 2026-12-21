import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AnuncianteDetalhe, CAMPAIGN_STATUS_LABEL, CampaignStatus, CampaignSummary, mensagensDoServidor } from '../campaigns/campaign.models';
import { CampaignsService } from '../campaigns/campaigns.service';
import { mascaraCnpj } from '../campaigns/gateway-cards';

const KYC_TEXTO: Record<string, string> = {
  Aprovado: 'Aprovado', PendenteAnalise: 'Em análise', AjustesSolicitados: 'Ajustes solicitados', Rascunho: 'Cadastro não enviado', Reprovado: 'Reprovado',
};
const EVENTO_TEXTO: Record<string, string> = {
  Criado: 'Pedido criado', Enviado: 'Enviado para análise', AjustesSolicitados: 'Ajustes solicitados', Reenviado: 'Reenviado para análise',
  Aprovado: 'Cadastro aprovado', Reprovado: 'Cadastro reprovado', ResponsavelTrocado: 'Responsável trocado',
  ResponsavelRemovido: 'Responsável removido', Reaberto: 'Pedido reaberto',
};
const DOC_TEXTO: Record<string, string> = {
  corporate: 'Contrato social', representative: 'Documento do responsável', 'representation-letter': 'Carta de representação',
};

/** Selo do vínculo: sem contrato (anunciante direto), ativo ou vencido. */
export function situacaoVinculo(d: AnuncianteDetalhe, hoje = new Date()): { texto: string; tom: 'verde' | 'vinho' | 'cinza' } {
  if (!d.vinculo?.fim) return { texto: 'Anunciante direto', tom: 'cinza' };
  return new Date(d.vinculo.fim) >= hoje ? { texto: 'Vínculo ativo', tom: 'verde' } : { texto: 'Vínculo expirado', tom: 'vinho' };
}

export const textoKyc = (status: string) => KYC_TEXTO[status] ?? status;
export const textoEvento = (evento: string) => EVENTO_TEXTO[evento] ?? evento;
export const textoDocumento = (tipo: string) => DOC_TEXTO[tipo] ?? tipo;
const tomKyc = (status: string) => status === 'Aprovado' ? 'verde' : status === 'PendenteAnalise' ? 'dourado' : status === 'Rascunho' ? 'cinza' : 'vinho';

/** VEI-RD-195: Detalhes do Anunciante (Figma, prancha Minhas Campanhas). */
@Component({
  selector: 'app-anunciante-detalhe',
  imports: [RouterLink, DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './anunciante-detalhe.scss',
  template: `
    <article class="adv">
      <div class="crumbs">
        <nav aria-label="Você está em"><a routerLink="/anunciante/clientes">Minhas Campanhas</a><span aria-hidden="true">›</span><strong aria-current="page">Detalhes do Anunciante</strong></nav>
        <a class="back" routerLink="/anunciante/clientes" aria-label="Voltar para Selecione o Anunciante">←</a>
      </div>
      @if (loading()) { <p>Carregando anunciante…</p> }
      @else if (notFound()) { <div class="empty"><h1>Anunciante não encontrado</h1><p>Ele não está na sua carteira ou o vínculo venceu.</p></div> }
      @else if (error()) { <p class="erro" role="alert">{{ error() }}</p> }
      @if (detalhe(); as d) {
        <section class="hero">
          <div class="hero__logo" aria-hidden="true">@if (d.logoUrl && !semLogo()) { <img [src]="d.logoUrl" alt="" (error)="semLogo.set(true)" /> } @else { ▦ }</div>
          <div class="hero__id">
            <span class="eyebrow">Anunciante</span>
            <h1>{{ d.nome }}</h1>
            @if (d.razaoSocial) { <p>{{ d.razaoSocial }}</p> }
            @if (d.cnpj) { <p class="muted">CNPJ: {{ cnpj(d.cnpj) }}</p> }
          </div>
          <dl class="hero__status">
            <div><dt>KYC</dt><dd><span [class]="'tag tag--' + tomKyc(d.kyc.status)">{{ textoKyc(d.kyc.status) }}</span></dd></div>
            <div><dt>Vínculo</dt><dd><span [class]="'tag tag--' + vinculo(d).tom">{{ vinculo(d).texto }}</span></dd></div>
          </dl>
        </section>
        <nav class="tabs-line" role="tablist">
          @for (nome of abas; track nome) {
            <button type="button" role="tab" [attr.aria-selected]="aba() === nome" [class.is-active]="aba() === nome" (click)="abrir(nome)">{{ nome }}</button>
          }
        </nav>
        <section class="panel">
          @switch (aba()) {
            @case ('Visão geral') {
              <header><h2>Situação atual</h2><span [class]="'tag tag--' + vinculo(d).tom">{{ vinculo(d).texto }}</span></header>
              <dl class="rows">
                <div><dt>Nome fantasia</dt><dd>{{ d.nome }}</dd></div>
                <div><dt>Razão social</dt><dd>{{ d.razaoSocial || '—' }}</dd></div>
                <div><dt>CNPJ</dt><dd>{{ d.cnpj ? cnpj(d.cnpj) : '—' }}</dd></div>
                <div><dt>Cidade/UF</dt><dd>{{ cidadeUf(d) }}</dd></div>
                <div><dt>Campanhas ativas</dt><dd>{{ d.campanhasAtivas }}</dd></div>
              </dl>
            }
            @case ('KYC e responsável') {
              <header><h2>Cadastro (KYC)</h2><span [class]="'tag tag--' + tomKyc(d.kyc.status)">{{ textoKyc(d.kyc.status) }}</span></header>
              <dl class="rows">
                <div><dt>Situação</dt><dd>{{ textoKyc(d.kyc.status) }}</dd></div>
                <div><dt>Analisado em</dt><dd>{{ d.kyc.analisadoEm ? (d.kyc.analisadoEm | date:'dd/MM/yyyy HH:mm') : '—' }}</dd></div>
              </dl>
              <h3>Documentos enviados</h3>
              @if (d.kyc.documentos.length) {
                <ul class="docs">@for (doc of d.kyc.documentos; track $index) { <li><strong>{{ textoDocumento(doc.tipo) }}</strong><span>{{ doc.nome }}</span><small>{{ doc.enviadoEm | date:'dd/MM/yyyy' }}</small></li> }</ul>
              } @else { <p class="muted">Cadastro anterior ao envio de documentos pelo App.</p> }
            }
            @case ('Vínculo com a Agência') {
              <header><h2>Vínculo com a Agência</h2><span [class]="'tag tag--' + vinculo(d).tom">{{ vinculo(d).texto }}</span></header>
              @if (d.vinculo; as v) {
                <dl class="rows">
                  <div><dt>Comissão de agência</dt><dd>{{ v.comissaoAgencia == null ? '—' : (v.comissaoAgencia | number:'1.0-2':'pt-BR') + '%' }}</dd></div>
                  <div><dt>Início do contrato</dt><dd>{{ v.inicio ? (v.inicio | date:'dd/MM/yyyy') : '—' }}</dd></div>
                  <div><dt>Fim do contrato</dt><dd>{{ v.fim ? (v.fim | date:'dd/MM/yyyy') : '—' }}</dd></div>
                </dl>
              } @else { <p class="muted">Este anunciante compra direto, sem agência.</p> }
            }
            @case ('Campanhas') {
              <header><h2>Campanhas</h2><a class="cta" routerLink="/anunciante/campanhas" [queryParams]="{ clienteId: d.id }">Ver todas</a></header>
              @if (carregandoCampanhas()) { <p>Carregando campanhas…</p> }
              @else if (campanhas().length) {
                <ul class="camps">
                  @for (c of campanhas(); track c.codigo) {
                    <li><a [routerLink]="['/anunciante/campanhas/campanha', c.codigo]">{{ c.nome }}</a>
                      <span class="muted">{{ c.dataInicio ? (c.dataInicio | date:'dd/MM/yyyy') : '' }}@if (c.dataFim) { — {{ c.dataFim | date:'dd/MM/yyyy' }}}</span>
                      <span class="tag tag--cinza">{{ statusCampanha(c.status) }}</span></li>
                  }
                </ul>
              } @else { <p class="muted">Nenhuma campanha deste anunciante.</p> }
            }
            @case ('Histórico') {
              <header><h2>Histórico</h2></header>
              @if (d.historico.length) {
                <ol class="timeline">@for (e of d.historico; track $index) { <li><time>{{ e.em | date:'dd/MM/yyyy HH:mm' }}</time><strong>{{ textoEvento(e.evento) }}</strong>@if (e.motivo) { <p>{{ e.motivo }}</p> }</li> }</ol>
              } @else { <p class="muted">Sem eventos registrados pelo App para este anunciante.</p> }
            }
          }
        </section>
      }
    </article>
  `,
})
export class AnuncianteDetalhePage {
  private readonly api = inject(CampaignsService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly detalhe = signal<AnuncianteDetalhe | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly error = signal('');
  readonly semLogo = signal(false);
  readonly abas = ['Visão geral', 'KYC e responsável', 'Vínculo com a Agência', 'Campanhas', 'Histórico'];
  readonly aba = signal('Visão geral');
  readonly campanhas = signal<CampaignSummary[]>([]);
  readonly carregandoCampanhas = signal(false);
  private campanhasPedidas = false;
  readonly cnpj = mascaraCnpj;
  readonly textoKyc = textoKyc;
  readonly textoEvento = textoEvento;
  readonly textoDocumento = textoDocumento;
  readonly tomKyc = tomKyc;
  readonly vinculo = (d: AnuncianteDetalhe) => situacaoVinculo(d);
  readonly cidadeUf = (d: AnuncianteDetalhe) => [d.cidade, d.uf].filter(Boolean).join(', ') || '—';
  readonly statusCampanha = (s: CampaignStatus) => CAMPAIGN_STATUS_LABEL[s] ?? s;

  constructor() {
    if (!Number.isInteger(this.id) || this.id <= 0) { this.notFound.set(true); this.loading.set(false); return; }
    this.api.client(this.id).subscribe({
      next: d => { this.detalhe.set(d); this.loading.set(false); },
      error: err => {
        this.notFound.set(err?.status === 404);
        this.error.set(mensagensDoServidor(err, 'Não foi possível carregar o anunciante.')[0]);
        this.loading.set(false);
      },
    });
  }

  /** A aba Campanhas busca a lista só quando é aberta. */
  abrir(nome: string) {
    this.aba.set(nome);
    if (nome !== 'Campanhas' || this.campanhasPedidas) return;
    this.campanhasPedidas = true;
    this.carregandoCampanhas.set(true);
    this.api.list(this.id).subscribe({
      next: lista => { this.campanhas.set(lista); this.carregandoCampanhas.set(false); },
      error: () => { this.campanhas.set([]); this.carregandoCampanhas.set(false); },
    });
  }
}
