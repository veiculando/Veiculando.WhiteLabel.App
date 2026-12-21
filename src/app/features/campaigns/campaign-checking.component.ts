import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, map, mergeMap, of } from 'rxjs';
import { CampaignChecking, CheckingState, mensagensDoServidor } from './campaign.models';
import { CampaignsService } from './campaigns.service';

const TEXTOS: Record<CheckingState, { titulo: string; texto: string; icone: string }> = {
  indisponivel: { titulo: 'Checking indisponível', icone: '◌', texto: 'O checking fica disponível quando a campanha começa a ser veiculada.' },
  parcial: { titulo: 'Checking Parcial', icone: '◷', texto: 'Acompanhe o relatório parcial de checking. A campanha começou a ser veiculada e as comprovações chegam conforme a exibidora publica as fotos.' },
  concluido: { titulo: 'Checking concluído', icone: '✓', texto: 'A campanha foi veiculada. Veja as fotos de comprovação de cada peça ou baixe o relatório.' },
};

/** Peças mostradas por vez e fotos baixadas ao mesmo tempo: uma campanha grande tem centenas. */
export const PECAS_POR_VEZ = 20;
const FOTOS_EM_PARALELO = 4;

/**
 * VEI-RD-199: aba Checking (Figma). Cartão do estado da campanha com "Ver checking" (fotos aprovadas
 * por peça) e "Baixar PDF". As fotos vêm como blob porque a chamada leva o token da sessão.
 */
@Component({
  selector: 'app-campaign-checking',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './campaign-checking.scss',
  template: `
    <section class="chk">
      <div class="chk__state">
        <span class="chk__icon" aria-hidden="true">{{ textos().icone }}</span>
        <h2>{{ textos().titulo }}</h2>
        <p>{{ textos().texto }}</p>
        @if (estado() !== 'indisponivel') {
          <div class="chk__actions">
            <button type="button" class="cta cta--primary" [attr.aria-expanded]="aberto()" (click)="alternar()">{{ aberto() ? 'Ocultar checking' : 'Ver checking' }}</button>
            <button type="button" class="cta" [disabled]="baixando()" (click)="baixarPdf()">⤓ {{ baixando() ? 'Gerando PDF…' : 'Baixar PDF' }}</button>
          </div>
        }
        @if (erro()) { <p class="chk__erro" role="alert">{{ erro() }}</p> }
      </div>
      @if (aberto()) {
        @if (carregando()) { <p>Carregando checking…</p> }
        @else if (dados(); as d) {
          <p class="chk__resumo"><strong>{{ d.comprovadas }} de {{ d.total }}</strong> {{ d.total === 1 ? 'peça' : 'peças' }} com comprovação publicada.</p>
          <ul class="chk__pecas">
            @for (p of visiveis(); track p.idPedidoItem) {
              <li>
                <header>
                  <div><strong>{{ p.endereco || 'Endereço não cadastrado' }}</strong>
                    <small>{{ linha(p) }} · {{ p.inicio | date:'dd/MM' }} a {{ p.fim | date:'dd/MM/yyyy' }}</small></div>
                  <span [class]="p.fotos.length ? 'tag tag--verde' : 'tag tag--cinza'">{{ p.fotos.length ? 'Comprovada' : 'Aguardando' }}</span>
                </header>
                @if (p.fotos.length) {
                  <div class="chk__fotos">
                    @for (f of p.fotos; track f.id) {
                      <button type="button" class="thumb" (click)="ampliar(f.id)" [attr.aria-label]="'Ampliar foto de ' + (p.endereco || p.codigo)">
                        @if (urls()[f.id]; as url) { <img [src]="url" alt="" /> } @else { <span>{{ falhou().has(f.id) ? 'Foto indisponível' : 'Carregando…' }}</span> }
                      </button>
                    }
                  </div>
                }
              </li>
            } @empty { <li class="chk__vazio">Nenhuma peça desta campanha tem checking ainda.</li> }
          </ul>
          @if (visiveis().length < d.pecas.length) {
            <button type="button" class="cta" (click)="mostrarMais()">Mostrar mais peças ({{ visiveis().length }} de {{ d.pecas.length }})</button>
          }
        }
      }
      @if (ampliada(); as url) {
        <div class="lightbox" role="dialog" aria-label="Foto ampliada" (click)="ampliada.set(null)">
          <img [src]="url" alt="Foto de comprovação" />
          <button type="button" class="cta">Fechar</button>
        </div>
      }
    </section>
  `,
})
export class CampaignCheckingComponent implements OnDestroy {
  readonly codigo = input.required<string>();
  readonly estado = input.required<CheckingState>();
  private readonly api = inject(CampaignsService);
  readonly aberto = signal(false);
  readonly carregando = signal(false);
  readonly dados = signal<CampaignChecking | null>(null);
  private readonly limite = signal(PECAS_POR_VEZ);
  readonly visiveis = computed(() => this.dados()?.pecas.slice(0, this.limite()) ?? []);
  private readonly filaFotos = new Subject<number>();
  readonly urls = signal<Record<number, string>>({});
  readonly falhou = signal(new Set<number>());
  readonly ampliada = signal<string | null>(null);
  readonly baixando = signal(false);
  readonly erro = signal('');
  readonly textos = () => TEXTOS[this.estado()] ?? TEXTOS.indisponivel;
  readonly linha = (p: { bairro: string | null; cidade: string | null; suporte: string | null; codigo: string }) =>
    [p.bairro, p.cidade, p.suporte, p.codigo].filter(Boolean).join(' · ');

  constructor() {
    this.filaFotos.pipe(
      mergeMap(id => this.api.checkingPhoto(this.codigo(), id).pipe(
        map(blob => ({ id, blob: blob as Blob | null })),
        catchError(() => of({ id, blob: null })),
      ), FOTOS_EM_PARALELO),
      takeUntilDestroyed(),
    ).subscribe(({ id, blob }) => {
      if (blob) this.urls.update(atual => ({ ...atual, [id]: URL.createObjectURL(blob) }));
      else this.falhou.update(atual => new Set(atual).add(id));
    });
  }

  alternar() {
    this.aberto.update(v => !v);
    if (!this.aberto() || this.dados() || this.carregando()) return;
    this.carregando.set(true);
    this.erro.set('');
    this.api.checking(this.codigo()).subscribe({
      next: d => { this.dados.set(d); this.carregando.set(false); this.pedirFotos(0); },
      error: err => { this.carregando.set(false); this.aberto.set(false); this.erro.set(mensagensDoServidor(err, 'Não foi possível carregar o checking.')[0]); },
    });
  }

  mostrarMais() {
    const inicio = this.visiveis().length;
    this.limite.update(n => n + PECAS_POR_VEZ);
    this.pedirFotos(inicio);
  }

  /** Só as fotos das peças que acabaram de aparecer. */
  private pedirFotos(inicio: number) {
    this.visiveis().slice(inicio).forEach(p => p.fotos.forEach(f => this.filaFotos.next(f.id)));
  }

  ampliar(id: number) { const url = this.urls()[id]; if (url) this.ampliada.set(url); }

  baixarPdf() {
    this.baixando.set(true);
    this.erro.set('');
    this.api.checkingPdf(this.codigo()).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Checking-${this.codigo()}.pdf`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url));
        this.baixando.set(false);
      },
      error: err => { this.baixando.set(false); this.erro.set(mensagensDoServidor(err, 'Não foi possível gerar o PDF do checking.')[0]); },
    });
  }

  ngOnDestroy() { Object.values(this.urls()).forEach(url => URL.revokeObjectURL(url)); }
}
