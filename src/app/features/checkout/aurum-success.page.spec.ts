import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CampaignsService } from '../campaigns/campaigns.service';
import { CartService } from '../../core/cart/cart.service';
import { AurumSuccessPage } from './aurum-success.page';

registerLocaleData(localePt, 'pt-BR');

// VEI-SUP-62: a simulação é salva sem cotação, então a confirmação mostra o valor gravado (preço do período).
describe('confirmação da simulação', () => {
  afterEach(() => history.replaceState(null, ''));

  it('mostra que é simulação, o número e o valor gravado, sem os passos da compra', () => {
    history.replaceState({ order: { orderCode: 'WMAB2Q-ABA1-E363', total: 8003.39, createdAt: '', simulation: true } }, '');
    TestBed.configureTestingModule({ imports: [AurumSuccessPage], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(AurumSuccessPage);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Simulação salva na campanha');
    expect(text).toContain('WMAB2Q-ABA1-E363');
    expect(text).toMatch(/R\$\s?8\.003,39/);
    expect(text).toContain('aba Pedidos');
    expect(text).not.toContain('O que acontece a seguir');
  });

  it('oferece voltar ao checkout e só limpa o carrinho quando o cliente pede (VEI-RD-183a)', async () => {
    history.replaceState({ order: { orderCode: 'S1', total: 10, createdAt: '', simulation: true } }, '');
    TestBed.configureTestingModule({ imports: [AurumSuccessPage], providers: [provideRouter([])] });
    const cart = TestBed.inject(CartService);
    const clear = vi.spyOn(cart, 'clear');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(AurumSuccessPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('a[href="/checkout"]')?.textContent).toContain('Voltar ao checkout');
    expect(clear).not.toHaveBeenCalled();

    (el.querySelector('.success-actions button') as HTMLButtonElement).click();
    expect(clear).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/mapa']);
  });
});

describe('resumo da simulação (VEI-SUP-84)', () => {
  afterEach(() => { history.replaceState(null, ''); TestBed.resetTestingModule(); vi.restoreAllMocks(); });

  function montar(order: object, summaryPdf = vi.fn().mockReturnValue(of(new Blob(['%PDF'])))) {
    history.replaceState({ order: { orderCode: 'C1-A', orderCodes: ['C1-A', 'C1-B'], total: 10, createdAt: '', simulation: true, campaignCode: 'C1', ...order } }, '');
    TestBed.configureTestingModule({ imports: [AurumSuccessPage], providers: [provideRouter([]), { provide: CampaignsService, useValue: { summaryPdf } }] });
    const fixture = TestBed.createComponent(AurumSuccessPage);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, summaryPdf };
  }
  const botao = (el: HTMLElement) => [...el.querySelectorAll('button')].find(b => b.textContent?.includes('Baixar resumo')) as HTMLButtonElement;

  it('avisa para qual e-mail o resumo foi e baixa o PDF dos pedidos da simulação', () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    const { el, summaryPdf } = montar({ summarySentTo: 'vendedora@aurum.com.br' });
    expect(el.textContent).toContain('vendedora@aurum.com.br');
    botao(el).click();
    expect(summaryPdf).toHaveBeenCalledWith('C1', ['C1-A', 'C1-B']);
  });

  it('sem envio, explica e mantém o download; erro no PDF vira mensagem', () => {
    const { el, fixture } = montar({ summarySentTo: null }, vi.fn().mockReturnValue(throwError(() => new Error('x'))));
    expect(el.textContent).toContain('Não foi possível enviar o resumo por e-mail');
    botao(el).click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Não foi possível gerar o PDF agora');
  });

  it('prévia sem campanha não mostra o bloco do resumo', () => {
    const { el } = montar({ campaignCode: undefined });
    expect(botao(el)).toBeUndefined();
  });

  it('abre no mapa só as peças da simulação, com todos os pedidos dela (VEI-RD-193)', () => {
    history.replaceState({ order: { orderCode: 'S1', orderCodes: ['S1', 'S2'], campaignCode: 'UMC-5DFE', total: 10, createdAt: '', simulation: true, summarySentTo: 'a@b.com' } }, '');
    TestBed.configureTestingModule({ imports: [AurumSuccessPage], providers: [provideRouter([]), { provide: CampaignsService, useValue: {} }] });
    const fixture = TestBed.createComponent(AurumSuccessPage);
    fixture.detectChanges();
    const link = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')].find(a => a.textContent?.includes('Ver no mapa'));
    expect(decodeURIComponent(link?.getAttribute('href') ?? '')).toBe('/mapa?campanha=UMC-5DFE&pedido=S1,S2');
    TestBed.resetTestingModule();
  });
});
