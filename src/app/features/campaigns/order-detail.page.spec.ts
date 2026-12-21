import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { OrderDetail } from './campaign.models';
import { CampaignsService } from './campaigns.service';
import { OrderDetailPage } from './order-detail.page';

registerLocaleData(localePt, 'pt-BR');

const detalhe = (parcial: Partial<OrderDetail> = {}): OrderDetail => ({
  codigo: 'UMC-5DFE-F39C', status: 'Confirmado', simulacao: false,
  campanha: { codigo: 'UMC-5DFE', nome: 'UMC 2027' }, anunciante: 'UNIVERSIDADE',
  estado: 'SP', cidade: 'MOGI DAS CRUZES',
  periodo: { codigo: 'B-50-2026', dataInicio: '2026-11-30', dataFim: '2026-12-13' },
  financeiro: {
    valorTabela: 10000, descontoNegociado: 2000, descontoNegociadoPercentual: 20, valorBruto: 8000,
    comissaoAgencia: 1600, comissaoAgenciaPercentual: 20, valorLiquidoVeiculacao: 6400,
  },
  execucao: { budget: 8000, confirmadas: { pecas: 1, valor: 6000 }, emAberto: { pecas: 1, valor: 2000 }, publicadas: { pecas: 0, valor: 0 } },
  itens: [
    { codigo: 'P-1', temFoto: true, suporte: 'Outdoor', endereco: 'Av. Brasil, 10', bairro: 'Centro', periodo: 'B-50-2026', status: 'Confirmado', valorTabela: 7500, desconto: 1500, descontoPercentual: 20, valorBruto: 6000 },
    { codigo: 'P-2', temFoto: false, suporte: null, endereco: 'Rua A', bairro: null, periodo: 'B-50-2026', status: 'Reservado', valorTabela: 2500, desconto: 500, descontoPercentual: 20, valorBruto: 2000 },
  ],
  ...parcial,
});

function montar(order: unknown) {
  TestBed.configureTestingModule({
    imports: [OrderDetailPage],
    providers: [
      provideRouter([]),
      { provide: CampaignsService, useValue: { order } },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ codigo: 'UMC-5DFE', pedido: 'UMC-5DFE-F39C' }) } } },
    ],
  });
  const fixture = TestBed.createComponent(OrderDetailPage);
  fixture.detectChanges();
  return fixture;
}

describe('Pedido Detalhe (VEI-RD-69)', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); });

  it('busca o pedido da campanha da rota e mostra cabeçalho e os quatro valores', () => {
    const order = vi.fn(() => of(detalhe()));
    const el = montar(order).nativeElement as HTMLElement;
    expect(order).toHaveBeenCalledWith('UMC-5DFE', 'UMC-5DFE-F39C');
    expect(el.querySelector('h1')?.textContent).toContain('Pedido #UMC-5DFE-F39C');
    const cards = [...el.querySelectorAll('.money p')].map(p => p.textContent ?? '');
    expect(cards).toHaveLength(4);
    expect(cards[0]).toContain('10.000,00');
    expect(cards[1]).toContain('8.000,00');
    expect(cards[2]).toContain('1.600,00');
    expect(cards[3]).toContain('6.400,00');
  });

  it('divide a barra de execução em confirmadas e em aberto, com publicadas à parte', () => {
    const fixture = montar(vi.fn(() => of(detalhe())));
    const el = fixture.nativeElement as HTMLElement;
    const segs = el.querySelectorAll<HTMLElement>('.seg');
    expect(segs).toHaveLength(2);
    expect(segs[0].style.width).toBe('75%');
    expect(segs[1].style.width).toBe('25%');
    expect((el.querySelector('meter') as HTMLMeterElement).value).toBe(0);
    expect(el.querySelector('.execucao__publicadas')?.textContent).toContain('0 de 2 peças');
  });

  it('calcula o percentual de publicadas pelas peças, não pelo valor', () => {
    const execucao = { budget: 8000, confirmadas: { pecas: 1, valor: 6000 }, emAberto: { pecas: 1, valor: 2000 }, publicadas: { pecas: 1, valor: 6000 } };
    const el = montar(vi.fn(() => of(detalhe({ execucao })))).nativeElement as HTMLElement;
    expect((el.querySelector('meter') as HTMLMeterElement).value).toBe(50);
    expect(el.querySelector('.execucao__publicadas')?.textContent).toContain('1 de 2 peças (50%)');
  });

  it('lista os itens, amplia a foto e mostra "Sem foto" quando não há', () => {
    const fixture = montar(vi.fn(() => of(detalhe())));
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.order__itens tbody tr')).toHaveLength(2);
    expect(el.querySelector('.thumb--vazio')?.textContent).toContain('Sem foto');
    const status = [...el.querySelectorAll('td[data-label="Status"]')].map(td => td.textContent?.trim());
    expect(status).toEqual(['Confirmado', 'Reservado']);
    (el.querySelector('button.thumb') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.lightbox img')?.getAttribute('src')).toBe('/api/wl/app/inventory/P-1/photo');
  });

  it('mostra a mensagem do servidor quando o pedido não existe', () => {
    const el = montar(vi.fn(() => throwError(() => ({ error: { message: 'Pedido não encontrado nesta campanha.' } })))).nativeElement as HTMLElement;
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Pedido não encontrado');
  });
});
