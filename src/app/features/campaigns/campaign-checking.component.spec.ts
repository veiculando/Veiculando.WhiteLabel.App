import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { CampaignChecking, CheckingState } from './campaign.models';
import { CampaignCheckingComponent, PECAS_POR_VEZ } from './campaign-checking.component';
import { CampaignsService } from './campaigns.service';

registerLocaleData(localePt, 'pt-BR');

const dados: CampaignChecking = {
  comprovadas: 1, total: 2, pecas: [
    { idPedidoItem: 1, codigo: 'P1', suporte: 'Outdoor', endereco: 'Av. Paulista, 1578', bairro: 'Bela Vista', cidade: 'São Paulo/SP',
      pedido: 'PED-1', inicio: '2026-07-01T00:00:00', fim: '2026-07-31T00:00:00', fotos: [{ id: 10, enviadaEm: '2026-07-02T12:00:00Z' }] },
    { idPedidoItem: 2, codigo: 'P2', suporte: 'Outdoor', endereco: null, bairro: null, cidade: 'Campinas/SP',
      pedido: 'PED-2', inicio: '2026-07-01T00:00:00', fim: '2026-07-31T00:00:00', fotos: [] },
  ],
};

function montar(estado: CheckingState, service: Partial<Record<keyof CampaignsService, unknown>>) {
  TestBed.configureTestingModule({ imports: [CampaignCheckingComponent], providers: [{ provide: CampaignsService, useValue: service }] });
  const fixture = TestBed.createComponent(CampaignCheckingComponent);
  fixture.componentRef.setInput('codigo', 'INV-2026');
  fixture.componentRef.setInput('estado', estado);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const botao = (el: HTMLElement, texto: string) => [...el.querySelectorAll('button')].find(b => b.textContent?.includes(texto)) as HTMLButtonElement | undefined;

describe('aba Checking (VEI-RD-199)', () => {
  beforeEach(() => { URL.createObjectURL = vi.fn(() => 'blob:foto'); URL.revokeObjectURL = vi.fn(); });
  afterEach(() => TestBed.resetTestingModule());

  it('indisponível: só o aviso, sem ações', () => {
    const { el } = montar('indisponivel', {});
    expect(el.querySelector('h2')?.textContent).toBe('Checking indisponível');
    expect(botao(el, 'Ver checking')).toBeUndefined();
    expect(botao(el, 'Baixar PDF')).toBeUndefined();
  });

  it('parcial: "Ver checking" busca uma vez e mostra as peças com as fotos aprovadas', () => {
    const checking = vi.fn().mockReturnValue(of(dados));
    const checkingPhoto = vi.fn().mockReturnValue(of(new Blob(['x'], { type: 'image/jpeg' })));
    const { el, fixture } = montar('parcial', { checking, checkingPhoto });
    expect(el.querySelector('h2')?.textContent).toBe('Checking Parcial');
    botao(el, 'Ver checking')!.click(); fixture.detectChanges();
    expect(checking).toHaveBeenCalledWith('INV-2026');
    expect(checkingPhoto).toHaveBeenCalledWith('INV-2026', 10);
    expect(el.querySelector('.chk__resumo')?.textContent).toContain('1 de 2');
    const pecas = [...el.querySelectorAll('.chk__pecas > li')];
    expect(pecas[0].querySelector('img')?.getAttribute('src')).toBe('blob:foto');
    expect(pecas[0].querySelector('.tag')?.textContent).toBe('Comprovada');
    expect(pecas[1].textContent).toContain('Endereço não cadastrado');
    expect(pecas[1].querySelector('.tag')?.textContent).toBe('Aguardando');
    botao(el, 'Ocultar checking')!.click(); fixture.detectChanges();
    botao(el, 'Ver checking')!.click(); fixture.detectChanges();
    expect(checking).toHaveBeenCalledTimes(1);
  });

  it('campanha grande: baixa 4 fotos por vez e só das peças visíveis', () => {
    const total = PECAS_POR_VEZ + 5;
    const pecas = Array.from({ length: total }, (_, i) => ({ ...dados.pecas[0], idPedidoItem: i, codigo: `P${i}`, fotos: [{ id: i, enviadaEm: '2026-07-02T12:00:00Z' }] }));
    const respostas: Subject<Blob>[] = [];
    const checkingPhoto = vi.fn(() => { const r = new Subject<Blob>(); respostas.push(r); return r; });
    const { el, fixture } = montar('concluido', { checking: vi.fn().mockReturnValue(of({ comprovadas: total, total, pecas })), checkingPhoto });
    const responder = (i: number) => { respostas[i].next(new Blob(['x'])); respostas[i].complete(); };

    botao(el, 'Ver checking')!.click(); fixture.detectChanges();
    expect(el.querySelectorAll('.chk__pecas > li')).toHaveLength(PECAS_POR_VEZ);
    expect(checkingPhoto).toHaveBeenCalledTimes(4);
    responder(0);
    expect(checkingPhoto).toHaveBeenCalledTimes(5);
    respostas[1].error(new Error('falhou')); fixture.detectChanges();
    expect(checkingPhoto).toHaveBeenCalledTimes(6);
    expect(el.textContent).toContain('Foto indisponível');
    for (let i = 2; i < PECAS_POR_VEZ; i++) responder(i);
    expect(checkingPhoto).toHaveBeenCalledTimes(PECAS_POR_VEZ);

    botao(el, 'Mostrar mais peças')!.click(); fixture.detectChanges();
    expect(el.querySelectorAll('.chk__pecas > li')).toHaveLength(total);
    expect(botao(el, 'Mostrar mais peças')).toBeUndefined();
    for (let i = PECAS_POR_VEZ; i < total; i++) responder(i);
    expect(checkingPhoto).toHaveBeenCalledTimes(total);
  });

  it('baixa o PDF e mostra o erro do servidor quando falha', () => {
    const checkingPdf = vi.fn()
      .mockReturnValueOnce(of(new Blob(['%PDF'], { type: 'application/pdf' })))
      .mockReturnValueOnce(throwError(() => ({ status: 500, error: { message: 'Falhou agora.' } })));
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { el, fixture } = montar('concluido', { checkingPdf });
    expect(el.querySelector('h2')?.textContent).toBe('Checking concluído');
    botao(el, 'Baixar PDF')!.click(); fixture.detectChanges();
    expect(clique).toHaveBeenCalledTimes(1);
    botao(el, 'Baixar PDF')!.click(); fixture.detectChanges();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Falhou agora.');
    clique.mockRestore();
  });
});
