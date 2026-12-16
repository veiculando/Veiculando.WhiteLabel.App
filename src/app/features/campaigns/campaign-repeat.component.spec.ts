import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { RepeatOption, RepeatOptions, RepeatQuotes, periodosDisponiveis } from './campaign.models';
import { CampaignRepeatComponent } from './campaign-repeat.component';
import { CampaignsService } from './campaigns.service';

registerLocaleData(localePt, 'pt-BR');

const periodo = (codigo: string, situacao: RepeatOption['situacao'], extra: Partial<RepeatOption> = {}): RepeatOption => ({
  codigo, dataInicio: '2027-01-04T00:00:00', dataFim: '2027-01-17T00:00:00', situacao,
  motivo: situacao === 'bloqueado' ? 'Já existe pedido da campanha neste período.' : null,
  pecasLivres: situacao === 'parcial' ? 1 : 2, pecasIndisponiveis: situacao === 'parcial' ? ['P-2'] : [],
  valor: 1000, substituiSimulacao: false, ampliaCampanha: false, ...extra,
});

const opcoes: RepeatOptions = {
  campanha: 'C-1', pedido: 'C-1-P1', dataFimCampanha: '2026-12-31T00:00:00', pecas: ['P-1', 'P-2'], maximoPeriodos: 26,
  periodos: [periodo('B-01', 'disponivel'), periodo('B-02', 'parcial'), periodo('B-03', 'bloqueado'), periodo('B-04', 'disponivel')],
};

const cotacao: RepeatQuotes = {
  cotacoes: [
    { periodo: 'B-01', dataInicio: '2027-01-04T00:00:00', dataFim: '2027-01-17T00:00:00', quoteId: 'q1', total: 1000, expiresAt: '', pecas: 2, pecasIndisponiveis: [] },
    { periodo: 'B-04', dataInicio: '2027-02-15T00:00:00', dataFim: '2027-02-28T00:00:00', quoteId: 'q4', total: 1200, expiresAt: '', pecas: 2, pecasIndisponiveis: [] },
  ],
  falhas: [], total: 2200, dataFimCampanha: '2026-12-31T00:00:00', novaDataFimCampanha: '2027-02-28T00:00:00',
};

function montar(service: Partial<Record<keyof CampaignsService, unknown>>) {
  TestBed.configureTestingModule({ imports: [CampaignRepeatComponent], providers: [{ provide: CampaignsService, useValue: service }] });
  const fixture = TestBed.createComponent(CampaignRepeatComponent);
  fixture.componentRef.setInput('campanha', 'C-1');
  fixture.componentRef.setInput('pedido', 'C-1-P1');
  fixture.detectChanges();
  return fixture;
}

const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');

describe('periodosDisponiveis (VEI-RD-192d)', () => {
  it('marca só os livres por inteiro, até o limite', () => {
    expect(periodosDisponiveis(opcoes.periodos, 26)).toEqual(['B-01', 'B-04']);
    expect(periodosDisponiveis(opcoes.periodos, 1)).toEqual(['B-01']);
  });
});

describe('Repetir em outros períodos (VEI-RD-192d)', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); });

  it('lista os períodos com motivo do bloqueio e pontos que faltam no parcial', () => {
    const fixture = montar({ repeatOptions: vi.fn().mockReturnValue(of(opcoes)) });
    const el: HTMLElement = fixture.nativeElement;
    expect(texto(el)).toContain('Já existe pedido da campanha neste período.');
    expect(texto(el)).toContain('Indisponível: P-2');
    const bloqueado = el.querySelector('[aria-label="Período B-03"]') as HTMLInputElement;
    expect(bloqueado.disabled).toBe(true);
  });

  it('cota os marcados, avisa a nova data final e confirma com termos', () => {
    const repeatQuote = vi.fn().mockReturnValue(of(cotacao));
    const repeatConfirm = vi.fn().mockReturnValue(of({
      resultados: [
        { periodo: 'B-01', quoteId: 'q1', confirmado: true, pedidos: ['C-1-N1'], total: 1000, motivo: null },
        { periodo: 'B-04', quoteId: 'q4', confirmado: false, pedidos: [], total: 0, motivo: 'Ponto reservado por outro pedido.' },
      ],
      confirmados: 1, total: 1000, dataFimCampanha: '2027-01-17T00:00:00',
    }));
    const fixture = montar({ repeatOptions: vi.fn().mockReturnValue(of(opcoes)), repeatQuote, repeatConfirm });
    const c = fixture.componentInstance;
    const fechou = vi.fn();
    c.closed.subscribe(fechou);

    c.marcarDisponiveis();
    c.revisar();
    fixture.detectChanges();
    expect(repeatQuote).toHaveBeenCalledWith('C-1', 'C-1-P1', ['B-01', 'B-04']);
    expect(texto(fixture.nativeElement)).toContain('passa de 31/12/2026 para 28/02/2027');

    c.confirmar();
    expect(repeatConfirm).not.toHaveBeenCalled(); // sem aceite dos termos
    c.termos.set(true);
    c.confirmar();
    fixture.detectChanges();
    expect(repeatConfirm).toHaveBeenCalledWith('C-1', 'C-1-P1', ['q1', 'q4'], expect.any(String));
    const resultado = texto(fixture.nativeElement);
    expect(resultado).toContain('1 de 2 período(s) confirmado(s)');
    expect(resultado).toContain('Pedido C-1-N1');
    expect(resultado).toContain('Ponto reservado por outro pedido.');

    c.fechar();
    expect(fechou).toHaveBeenCalledWith(true);
  });

  it('reenviar depois de erro usa a mesma chave de idempotência', () => {
    const repeatConfirm = vi.fn()
      .mockReturnValueOnce(throwError(() => ({ status: 0 })))
      .mockReturnValueOnce(of({ resultados: [], confirmados: 0, total: 0, dataFimCampanha: '' }));
    const fixture = montar({
      repeatOptions: vi.fn().mockReturnValue(of(opcoes)), repeatQuote: vi.fn().mockReturnValue(of(cotacao)), repeatConfirm,
    });
    const c = fixture.componentInstance;
    c.alternar('B-01');
    c.revisar();
    c.termos.set(true);
    c.confirmar();
    expect(c.erro()).toBe('Não foi possível confirmar. Tente novamente.');
    c.confirmar();
    expect(repeatConfirm.mock.calls[1][3]).toBe(repeatConfirm.mock.calls[0][3]);
  });

  it('parcial não entra no "marcar todos" e o limite trava novas marcações', () => {
    const fixture = montar({ repeatOptions: vi.fn().mockReturnValue(of({ ...opcoes, maximoPeriodos: 1 })) });
    const c = fixture.componentInstance;
    c.marcarDisponiveis();
    fixture.detectChanges();
    expect(c.selecionados()).toEqual(['B-01']);
    expect((fixture.nativeElement.querySelector('[aria-label="Período B-04"]') as HTMLInputElement).disabled).toBe(true);
  });
});
