import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AnunciantesService, Representacao } from '../../core/anunciantes/anunciantes.service';
import { AppClient } from './campaign.models';
import { CampaignsService } from './campaigns.service';
import { ClientsGatewayPage } from './clients-gateway.page';
import { dataCurta, filtrarCards, mascaraCnpj, montarCards } from './gateway-cards';

const HOJE = new Date('2026-12-18T12:00:00');

const rep = (parcial: Partial<Representacao>): Representacao => ({
  id: 'r1', clienteId: 0, status: 'PendenteAnalise', origem: 'Cadastro', motivo: null, comissaoAgencia: 12,
  inicioContrato: '2026-01-01', fimContrato: '2028-01-01', atualizadoEm: '2026-08-05T10:00:00', nome: 'Solar Energia',
  razaoSocial: 'Solar Energia LTDA', cnpj: '29771004000109', documentos: [], ...parcial,
});

const clientes: AppClient[] = [
  { id: 1, nome: 'Ambev S.A.', cnpj: '07526557000100', logoUrl: 'https://blob/ambev.png', campanhasAtivas: 8 },
  { id: 2, nome: 'Vivo Telecom', cnpj: '02.558.157/0001-62', campanhasAtivas: 1 },
];

describe('cards do gateway "Selecione o Anunciante" (VEI-RD-194)', () => {
  it('cliente vigente: vínculo ativo, campanhas ativas e Ver campanhas', () => {
    const [ambev, vivo] = montarCards(clientes, [], HOJE);
    expect(ambev).toMatchObject({ nome: 'Ambev S.A.', cnpj: '07.526.557/0001-00', logoUrl: 'https://blob/ambev.png',
      selo: { texto: 'Vínculo ativo', tom: 'verde' }, rodape: '8 campanhas ativas', kyc: 'Aprovado', vinculo: 'ativo' });
    expect(ambev.acao).toEqual({ texto: 'Ver campanhas', link: '/anunciante/campanhas', queryParams: { clienteId: 1 }, primaria: true });
    expect(vivo.rodape).toBe('1 campanha ativa');
    expect(vivo.cnpj).toBe('02.558.157/0001-62');
  });

  it('pedidos de representação viram cards com o próximo passo', () => {
    const cards = montarCards([], [
      rep({ id: 'a', clienteId: 10, status: 'PendenteAnalise' }),
      rep({ id: 'b', clienteId: 11, status: 'AjustesSolicitados', nome: 'Lumina Farma', motivo: 'Cartão CNPJ ilegível.' }),
      rep({ id: 'c', clienteId: 12, status: 'Rascunho', nome: 'Verde Flor' }),
      rep({ id: 'd', clienteId: 13, status: 'Reprovado', nome: 'X', motivo: null }),
      rep({ id: 'e', clienteId: 14, status: 'Aprovado', nome: 'Órbita Motors', fimContrato: '2026-07-31' }),
    ], HOJE);
    expect(cards.map(c => [c.selo.texto, c.rodape, c.acao?.texto])).toEqual([
      ['KYC em análise', 'Enviado em 05 Ago 2026', 'Acompanhar'],
      ['Ajustes solicitados', 'Cartão CNPJ ilegível.', 'Corrigir pendências'],
      ['Cadastro não enviado', 'Rascunho salvo em 05 Ago 2026', 'Continuar cadastro'],
      ['Reprovado', 'A exibidora não aprovou o cadastro.', 'Ver pedido'],
      ['Vínculo expirado', 'Expirado em 31 Jul 2026', 'Renovar vínculo'],
    ]);
    expect(cards.every(c => c.acao?.link === '/anunciante/clientes/novo')).toBe(true);
  });

  it('cliente vigente esconde os pedidos dele; aprovado ainda vigente não duplica; vale o pedido mais recente', () => {
    const cards = montarCards(clientes, [
      rep({ id: 'x', clienteId: 1, status: 'Aprovado', fimContrato: '2025-01-01' }),
      rep({ id: 'y', clienteId: 20, status: 'Aprovado', fimContrato: '2027-12-31' }),
      rep({ id: 'z1', clienteId: 30, status: 'AjustesSolicitados', atualizadoEm: '2026-08-01T00:00:00' }),
      rep({ id: 'z2', clienteId: 30, status: 'PendenteAnalise', atualizadoEm: '2026-08-10T00:00:00' }),
    ], HOJE);
    expect(cards.map(c => c.chave)).toEqual(['c-1', 'c-2', 'r-z2']);
  });

  it('filtra por nome, CNPJ com ou sem máscara, KYC e vínculo', () => {
    const cards = montarCards(clientes, [rep({ id: 'a', clienteId: 10 }), rep({ id: 'e', clienteId: 14, status: 'Aprovado', nome: 'Órbita', fimContrato: '2026-07-31' })], HOJE);
    expect(filtrarCards(cards, 'amb', '', '').map(c => c.nome)).toEqual(['Ambev S.A.']);
    expect(filtrarCards(cards, '07.526', '', '').map(c => c.nome)).toEqual(['Ambev S.A.']);
    expect(filtrarCards(cards, '', 'PendenteAnalise', '').map(c => c.nome)).toEqual(['Solar Energia']);
    expect(filtrarCards(cards, '', '', 'expirado').map(c => c.nome)).toEqual(['Órbita']);
    expect(filtrarCards(cards, '', 'Aprovado', 'ativo').map(c => c.nome)).toEqual(['Ambev S.A.', 'Vivo Telecom']);
  });

  it('formata data e CNPJ sem quebrar com valores sujos', () => {
    expect(dataCurta('2026-07-31')).toBe('31 Jul 2026');
    expect(dataCurta(null)).toBe('');
    expect(mascaraCnpj('123')).toBe('123');
    expect(mascaraCnpj(null)).toBeNull();
  });
});

describe('página do gateway (VEI-RD-194)', () => {
  afterEach(() => TestBed.resetTestingModule());

  function montar(podeAdicionarAnunciante: boolean, pedidos: Representacao[] = []) {
    const listar = vi.fn().mockReturnValue(of(pedidos));
    TestBed.configureTestingModule({
      imports: [ClientsGatewayPage],
      providers: [
        provideRouter([]),
        { provide: CampaignsService, useValue: { clients: () => of({ perfil: podeAdicionarAnunciante ? 'agencia' : 'anunciante_direto', podeAdicionarAnunciante, clientes }) } },
        { provide: AnunciantesService, useValue: { listar } },
      ],
    });
    const fixture = TestBed.createComponent(ClientsGatewayPage);
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, fixture, listar };
  }

  it('agência: cards dos clientes e dos pedidos, e o botão de adicionar', () => {
    const { el, listar } = montar(true, [rep({ id: 'a', clienteId: 10 })]);
    expect(listar).toHaveBeenCalled();
    expect([...el.querySelectorAll('.gw-card h2')].map(h => h.textContent)).toEqual(['Ambev S.A.', 'Vivo Telecom', 'Solar Energia']);
    expect(el.querySelector('a.add')?.getAttribute('href')).toBe('/anunciante/clientes/novo');
    const ver = el.querySelector<HTMLAnchorElement>('.gw-card .cta--primary')!;
    expect(decodeURIComponent(ver.getAttribute('href')!)).toBe('/anunciante/campanhas?clienteId=1');
  });

  it('anunciante direto: só os clientes, sem pedidos nem botão de adicionar', () => {
    const { el, listar } = montar(false);
    expect(listar).not.toHaveBeenCalled();
    expect(el.querySelectorAll('.gw-card')).toHaveLength(2);
    expect(el.querySelector('a.add')).toBeNull();
  });

  it('filtro sem resultado avisa', () => {
    const { el, fixture } = montar(false);
    const select = el.querySelectorAll('select')[1] as HTMLSelectElement;
    select.value = 'expirado'; select.dispatchEvent(new Event('change')); fixture.detectChanges();
    expect(el.textContent).toContain('Nenhum anunciante encontrado com esses filtros.');
  });
});

describe('lápis do gateway (VEI-RD-195)', () => {
  it('só o cliente vigente abre Detalhes do Anunciante', () => {
    const cards = montarCards(clientes, [rep({ id: 'a', clienteId: 10 })], HOJE);
    expect(cards.map(c => c.detalhe)).toEqual(['/anunciante/clientes/1', '/anunciante/clientes/2', undefined]);
  });
});
