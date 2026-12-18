import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { CartService } from '../../core/cart/cart.service';
import { OrderConfirmation } from '../../core/api/app-api.models';
import { CampaignsService } from '../campaigns/campaigns.service';

@Component({imports:[RouterLink,CurrencyPipe],changeDetection:ChangeDetectionStrategy.OnPush,template:`
  <main class="aurum-success"><div class="success-check" aria-hidden="true">✓</div>
    @if(order?.simulation){<p class="success-eyebrow">Simulação salva</p><h1>Simulação salva na campanha</h1><p class="success-lead">Nenhuma compra foi solicitada e as peças não ficam reservadas. A simulação aparece na aba Pedidos da campanha, em Campanhas. Para comprar, feche o pedido com as mesmas peças: ele substitui a simulação.</p><div class="success-protocol"><span>Número da simulação</span><strong>{{order!.orderCode}}</strong><button type="button" (click)="copyCode()">Copiar</button></div>@if(order!.campaignCode&&!order!.prototype){<div class="success-summary" role="status">@if(order!.summarySentTo){<p>Enviamos o resumo com os pontos, fotos e valores para <strong>{{order!.summarySentTo}}</strong>. Confira na caixa de entrada.</p>}@else{<p>Não foi possível enviar o resumo por e-mail agora. Baixe o PDF abaixo.</p>}<button type="button" [disabled]="baixando()" (click)="downloadSummary()">{{baixando()?'Gerando PDF…':'Baixar resumo (PDF)'}}</button>@if(erroResumo()){<p class="success-summary__error" role="alert">{{erroResumo()}}</p>}</div>}<p class="success-lead">Valor da simulação com o preço do período: <strong>{{order!.total | currency:'BRL':'symbol':'1.2-2':'pt-BR'}}</strong>. A cotação confirma preço e disponibilidade ao fechar o pedido.</p>}@else if(order){<p class="success-eyebrow">Pedido enviado</p><h1>{{order.prototype?'Simulação concluída':'Pedido enviado com sucesso'}}</h1><p class="success-lead">{{order.prototype?'Esta confirmação é apenas uma prévia. Nenhuma compra real foi registrada.':'Recebemos sua solicitação de compra. A equipe confirmará disponibilidade e próximos passos.'}}</p><div class="success-protocol"><span>Número do protocolo</span><strong>{{order.orderCode}}</strong><button type="button" (click)="copyCode()">Copiar</button></div><section class="success-steps"><h2>O que acontece a seguir</h2><div><span>1</span><p><strong>Análise de disponibilidade</strong><small>A equipe verifica as peças selecionadas e confirma as condições solicitadas.</small></p></div><div><span>2</span><p><strong>Contato comercial</strong><small>Você receberá os próximos passos pelos canais cadastrados.</small></p></div></section>}@else{<h1>Não há pedido nesta sessão.</h1><p>Para ver uma confirmação, conclua o checkout.</p>}
    @if(order?.simulation){<div class="success-actions">@if(order!.campaignCode&&!order!.prototype){<a routerLink="/mapa" [queryParams]="{campanha:order!.campaignCode,pedido:(order!.orderCodes??[order!.orderCode]).join(',')}">Ver no mapa</a>}<a routerLink="/checkout">Voltar ao checkout</a><button type="button" (click)="clearAndGoToMap()">Limpar carrinho e voltar ao mapa</button></div>}@else{<a routerLink="/mapa">Voltar ao mapa</a>}
  </main>`})
export class AurumSuccessPage {
  readonly order=(history.state.order as OrderConfirmation|undefined)??null;
  private readonly cart=inject(CartService);
  private readonly router=inject(Router);
  private readonly campaigns=inject(CampaignsService);
  readonly baixando=signal(false);
  readonly erroResumo=signal('');
  /** VEI-SUP-84: o mesmo PDF que foi por e-mail, baixado com o token da sessão. */
  downloadSummary(){
    const o=this.order;
    if(!o?.campaignCode)return;
    this.baixando.set(true);this.erroResumo.set('');
    this.campaigns.summaryPdf(o.campaignCode,o.orderCodes??[o.orderCode]).subscribe({
      next:blob=>{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`Simulacao-${o.campaignCode}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url));this.baixando.set(false);},
      error:()=>{this.baixando.set(false);this.erroResumo.set('Não foi possível gerar o PDF agora. Tente novamente.');},
    });
  }
  copyCode(){if(this.order)void navigator.clipboard?.writeText(this.order.orderCode);}
  /** VEI-RD-183a: a simulação mantém o carrinho; limpar é escolha do cliente. */
  clearAndGoToMap(){this.cart.clear();void this.router.navigate(['/mapa']);}
}
