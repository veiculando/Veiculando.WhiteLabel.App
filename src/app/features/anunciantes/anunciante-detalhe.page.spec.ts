import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AnuncianteDetalhe } from '../campaigns/campaign.models';
import { CampaignsService } from '../campaigns/campaigns.service';
import { AnuncianteDetalhePage, situacaoVinculo, textoEvento } from './anunciante-detalhe.page';

registerLocaleData(localePt, 'pt-BR');

const detalhe = (parcial: Partial<AnuncianteDetalhe> = {}): AnuncianteDetalhe => ({
  id: 7, nome: 'Ambev S.A.', razaoSocial: 'Ambev S.A.', cnpj: '07526557000100', cidade: 'São Paulo', uf: 'SP',
  logoUrl: null, campanhasAtivas: 8,
  kyc: { status: 'Aprovado', analisadoEm: '2026-08-05T13:00:00Z', documentos: [{ tipo: 'corporate', nome: 'contrato.pdf', enviadoEm: '2026-08-01T10:00:00Z' }] },
  vinculo: { comissaoAgencia: 12, inicio: '2026-01-01T00:00:00Z', fim: '2099-01-01T00:00:00Z' },
  historico: [{ evento: 'Aprovado', status: 'Aprovado', motivo: null, em: '2026-08-05T13:00:00Z' },
              { evento: 'AjustesSolicitados', status: 'AjustesSolicitados', motivo: 'Cartão CNPJ ilegível.', em: '2026-08-02T10:00:00Z' }],
  ...parcial,
});

function montar(service: Partial<Record<keyof CampaignsService, unknown>>, id = '7') {
  TestBed.configureTestingModule({
    imports: [AnuncianteDetalhePage],
    providers: [
      provideRouter([]),
      { provide: CampaignsService, useValue: service },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id }) } } },
    ],
  });
  const fixture = TestBed.createComponent(AnuncianteDetalhePage);
  fixture.detectChanges();
  return fixture;
}

const aba = (el: HTMLElement, nome: string) => [...el.querySelectorAll<HTMLButtonElement>('[role=tab]')].find(b => b.textContent?.trim() === nome)!;

describe('Detalhes do Anunciante (VEI-RD-195)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('mostra a visão geral do Figma com KYC e vínculo', () => {
    const el: HTMLElement = montar({ client: vi.fn().mockReturnValue(of(detalhe())) }).nativeElement;
    expect(el.querySelector('h1')?.textContent).toBe('Ambev S.A.');
    expect(el.textContent).toContain('CNPJ: 07.526.557/0001-00');
    expect([...el.querySelectorAll('.hero .tag')].map(t => t.textContent)).toEqual(['Aprovado', 'Vínculo ativo']);
    const linhas = [...el.querySelectorAll('.rows div')].map(d => `${d.querySelector('dt')?.textContent} ${d.querySelector('dd')?.textContent?.trim()}`);
    expect(linhas).toEqual(['Nome fantasia Ambev S.A.', 'Razão social Ambev S.A.', 'CNPJ 07.526.557/0001-00', 'Cidade/UF São Paulo, SP', 'Campanhas ativas 8']);
  });

  it('abas de KYC, vínculo e histórico usam os dados do pedido de representação', () => {
    const fixture = montar({ client: vi.fn().mockReturnValue(of(detalhe())) });
    const el: HTMLElement = fixture.nativeElement;
    aba(el, 'KYC e responsável').click(); fixture.detectChanges();
    expect(el.querySelector('.docs')?.textContent).toContain('Contrato social');
    aba(el, 'Vínculo com a Agência').click(); fixture.detectChanges();
    expect(el.querySelector('.rows')?.textContent).toContain('12%');
    aba(el, 'Histórico').click(); fixture.detectChanges();
    const eventos = [...el.querySelectorAll('.timeline strong')].map(s => s.textContent);
    expect(eventos).toEqual(['Cadastro aprovado', 'Ajustes solicitados']);
    expect(el.querySelector('.timeline')?.textContent).toContain('Cartão CNPJ ilegível.');
  });

  it('busca as campanhas só ao abrir a aba', () => {
    const list = vi.fn().mockReturnValue(of([{ codigo: 'C1', nome: 'Inverno', status: 'em_exibicao', dataInicio: '2026-07-01', dataFim: '2026-08-31' }]));
    const fixture = montar({ client: vi.fn().mockReturnValue(of(detalhe())), list });
    const el: HTMLElement = fixture.nativeElement;
    expect(list).not.toHaveBeenCalled();
    aba(el, 'Campanhas').click(); fixture.detectChanges();
    aba(el, 'Campanhas').click(); fixture.detectChanges();
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith(7);
    expect(el.querySelector('.camps a')?.getAttribute('href')).toBe('/anunciante/campanhas/campanha/C1');
  });

  it('anunciante direto não tem vínculo; fora da carteira é "não encontrado"', () => {
    expect(situacaoVinculo(detalhe({ vinculo: null }))).toEqual({ texto: 'Anunciante direto', tom: 'cinza' });
    expect(situacaoVinculo(detalhe({ vinculo: { comissaoAgencia: 0, inicio: null, fim: '2020-01-01T00:00:00Z' } })).texto).toBe('Vínculo expirado');
    expect(textoEvento('Desconhecido')).toBe('Desconhecido');
    const el: HTMLElement = montar({ client: vi.fn().mockReturnValue(throwError(() => ({ status: 404 }))) }).nativeElement;
    expect(el.textContent).toContain('Anunciante não encontrado');
  });
});
