import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CampaignDetail, CampaignOrderRow } from './campaign.models';
import { CampaignDetailPage, agruparPedidos, nomeEstado, tomStatusPedido, valorSimulacoes } from './campaign-detail.page';
import { CampaignsService } from './campaigns.service';

registerLocaleData(localePt, 'pt-BR');

const pedido = (parcial: Partial<CampaignOrderRow> = {}): CampaignOrderRow => ({
  estado: 'SP', cidade: 'MOGI DAS CRUZES', codigo: 'UMC-5DFE-F39C',
  periodo: { codigo: 'B-50-2026', dataInicio: '2026-11-30', dataFim: '2026-12-13' },
  status: 'Confirmado', simulacao: false, podeAprovar: true, pecas: 2, valor: 8575.06, ...parcial,
});

const campanha = (pedidos: CampaignOrderRow[]) => ({
  codigo: 'UMC-5DFE', nome: 'UMC 2027', status: 'rascunho',
  anunciante: { id: 1, nome: 'UNIVERSIDADE', cnpj: '00000000000191' },
  dataInicio: '2026-11-30', dataFim: '2026-12-13', budgetTotal: 0, pedidosConfirmados: 8575.06, pedidosPendentes: 0,
  verbaDisponivel: null, totalPecas: 2, pecasConfirmadas: 0, pecasPendentes: 2, pecasPublicadas: 0,
  podeEditar: false, podeVerRelatorio: false, pedidos, motivos: [], layouts: [], producao: [],
  checking: { estado: 'indisponivel' },
}) as unknown as CampaignDetail;

function montar(service: Partial<Record<keyof CampaignsService, unknown>>) {
  TestBed.configureTestingModule({
    imports: [CampaignDetailPage],
    providers: [
      provideRouter([]),
      { provide: CampaignsService, useValue: service },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ codigo: 'UMC-5DFE' }) } } },
    ],
  });
  const fixture = TestBed.createComponent(CampaignDetailPage);
  fixture.detectChanges();
  return fixture;
}

const botaoAprovar = (el: HTMLElement) =>
  [...el.querySelectorAll('button')].find(b => b.textContent?.includes('Aprovar pedido')) as HTMLButtonElement | undefined;

describe('Detalhe da campanha: aprovar pedido (VEI-SUP-60)', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); });

  it('aprova o pedido confirmado e recarrega a campanha', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const detail = vi.fn()
      .mockReturnValueOnce(of(campanha([pedido()])))
      .mockReturnValueOnce(of(campanha([pedido({ status: 'Aprovado', podeAprovar: false })])));
    const approveOrder = vi.fn().mockReturnValue(of({ codigo: 'UMC-5DFE-F39C', status: 'Aprovado', pedidosInsercao: ['PI-1'] }));
    const fixture = montar({ detail, approveOrder });
    const el: HTMLElement = fixture.nativeElement;

    botaoAprovar(el)!.click();
    fixture.detectChanges();

    expect(approveOrder).toHaveBeenCalledWith('UMC-5DFE', 'UMC-5DFE-F39C');
    expect(detail).toHaveBeenCalledTimes(2);
    expect(botaoAprovar(el)).toBeUndefined();
    expect(el.textContent).toContain('pedido de inserção');
  });

  it('não mostra o botão quando o pedido ainda não foi confirmado', () => {
    const fixture = montar({ detail: vi.fn().mockReturnValue(of(campanha([pedido({ status: 'Solicitado', podeAprovar: false })]))) });
    expect(botaoAprovar(fixture.nativeElement)).toBeUndefined();
  });

  it('mostra a mensagem do servidor quando a aprovação é recusada', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const approveOrder = vi.fn().mockReturnValue(throwError(() => ({ status: 409, error: { message: 'Este pedido não pode mais ser aprovado.' } })));
    const fixture = montar({ detail: vi.fn().mockReturnValue(of(campanha([pedido()]))), approveOrder });
    const el: HTMLElement = fixture.nativeElement;

    botaoAprovar(el)!.click();
    fixture.detectChanges();

    expect(el.textContent).toContain('Este pedido não pode mais ser aprovado.');
  });
});

describe('Detalhe da campanha: baixar PI (VEI-RD-190)', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); });
  const botaoPi = (el: HTMLElement) =>
    [...el.querySelectorAll('button')].find(b => b.textContent?.includes('Baixar PI')) as HTMLButtonElement | undefined;

  it('baixa o PDF do PI do pedido aprovado', () => {
    const blob = new Blob(['%PDF'], { type: 'application/pdf' });
    const piPdf = vi.fn().mockReturnValue(of(blob));
    const createUrl = vi.fn().mockReturnValue('blob:pi');
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const aprovado = pedido({ status: 'Aprovado', podeAprovar: false, pedidosInsercao: ['UMC-5DFE-F39C_PI-AUR-319'] });
    const fixture = montar({ detail: vi.fn().mockReturnValue(of(campanha([aprovado]))), piPdf });

    botaoPi(fixture.nativeElement)!.click();

    expect(piPdf).toHaveBeenCalledWith('UMC-5DFE', 'UMC-5DFE-F39C_PI-AUR-319');
    expect(createUrl).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalled();
  });

  it('não mostra o botão enquanto o pedido não tem PI', () => {
    const fixture = montar({ detail: vi.fn().mockReturnValue(of(campanha([pedido()]))) });
    expect(botaoPi(fixture.nativeElement)).toBeUndefined();
  });

  it('mostra a mensagem do servidor quando o PDF falha', () => {
    const piPdf = vi.fn().mockReturnValue(throwError(() => ({ status: 502, error: { message: 'Não foi possível gerar o PDF deste pedido agora. Tente novamente.' } })));
    const aprovado = pedido({ status: 'Aprovado', podeAprovar: false, pedidosInsercao: ['PI-1'] });
    const fixture = montar({ detail: vi.fn().mockReturnValue(of(campanha([aprovado]))), piPdf });
    const el: HTMLElement = fixture.nativeElement;

    botaoPi(el)!.click();
    fixture.detectChanges();

    expect(el.textContent).toContain('Não foi possível gerar o PDF deste pedido agora.');
  });
});

describe('Detalhe da campanha: pontos reservados (VEI-SUP-79)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('lista o endereço de cada ponto do pedido', () => {
    const itens = [
      { codigo: 'MOCAUR101_1_3', suporte: 'Outdoor', endereco: 'ROD. MOGI DUTRA, KM 0,5', bairro: 'PONTE GRANDE', referencia: 'Entrada principal', valor: 5697.65 },
      { codigo: 'MOCAUR104_1_2', suporte: 'Outdoor', endereco: null, bairro: null, referencia: null, valor: 4382.81 },
    ];
    const el: HTMLElement = montar({ detail: vi.fn().mockReturnValue(of(campanha([pedido({ itens })]))) }).nativeElement;
    const pontos = [...el.querySelectorAll('.pontos li')].map(li => li.textContent ?? '');

    expect(pontos).toHaveLength(2);
    expect(pontos[0]).toContain('ROD. MOGI DUTRA, KM 0,5');
    expect(pontos[0]).toContain('PONTE GRANDE · Entrada principal · Outdoor · MOCAUR101_1_3');
    expect(pontos[0]).toContain('5.697,65');
    expect(pontos[1]).toContain('Endereço não informado');
    expect(pontos[1]).toContain('Outdoor · MOCAUR104_1_2');
  });

  it('não mostra a seção quando o servidor ainda não devolve os pontos', () => {
    const el: HTMLElement = montar({ detail: vi.fn().mockReturnValue(of(campanha([pedido()]))) }).nativeElement;
    expect(el.querySelector('.pontos')).toBeNull();
  });
});

describe('Detalhe da campanha: repetir pedido (VEI-RD-192d)', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); });
  const botaoRepetir = (el: HTMLElement) => [...el.querySelectorAll('button')].find(b => b.textContent?.includes('Repetir em outros períodos'));

  it('mostra o botão só quando o BFF permite', () => {
    const sem = montar({ detail: vi.fn().mockReturnValue(of(campanha([pedido()]))) });
    expect(botaoRepetir(sem.nativeElement)).toBeUndefined();
    TestBed.resetTestingModule();
    const com = montar({ detail: vi.fn().mockReturnValue(of({ ...campanha([pedido()]), podeRepetirPedido: true })) });
    expect(botaoRepetir(com.nativeElement)).toBeDefined();
  });
});

describe('Detalhe da campanha: Repetir pedidos com escolha (VEI-RD-196f)', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); });
  const botao = (el: HTMLElement, texto: string) =>
    [...el.querySelectorAll('button')].find(b => b.textContent?.trim() === texto) as HTMLButtonElement | undefined;
  const pedidos = [pedido({ codigo: 'A-1' }), pedido({ codigo: 'B-2' }), pedido({ codigo: 'C-3' })];
  const repeatOptions = vi.fn().mockReturnValue(of({ campanha: 'UMC-5DFE', pedido: '', dataFimCampanha: '2026-12-13', pecas: [], maximoPeriodos: 26, periodos: [] }));

  function abrir() {
    const fixture = montar({ detail: vi.fn().mockReturnValue(of({ ...campanha(pedidos), podeRepetirPedido: true })), repeatOptions });
    const el: HTMLElement = fixture.nativeElement;
    botao(el, 'Repetir pedidos')!.click();
    fixture.detectChanges();
    return { fixture, el };
  }

  it('sem permissão do BFF, não mostra o botão', () => {
    const el: HTMLElement = montar({ detail: vi.fn().mockReturnValue(of(campanha(pedidos))) }).nativeElement;
    expect(botao(el, 'Repetir pedidos')).toBeUndefined();
  });

  it('sem pedido escolhido, Continuar fica desabilitado', () => {
    const { el } = abrir();
    expect(el.querySelectorAll('[aria-label="Escolher pedidos para repetir"] input[type=checkbox]').length).toBe(3);
    expect(botao(el, 'Continuar')!.disabled).toBe(true);
  });

  it('abre a repetição só dos escolhidos, um depois do outro', () => {
    const { fixture, el } = abrir();
    const page = fixture.componentInstance;
    (el.querySelector('[aria-label="Pedido C-3"]') as HTMLInputElement).click();
    (el.querySelector('[aria-label="Pedido A-1"]') as HTMLInputElement).click();
    fixture.detectChanges();
    botao(el, 'Continuar')!.click();
    fixture.detectChanges();

    expect(page.repetindo()).toBe('A-1');
    expect(el.querySelector('[aria-label="Escolher pedidos para repetir"]')).toBeNull();
    page.fecharRepeticao(false);
    fixture.detectChanges();
    expect(page.repetindo()).toBe('C-3');
    page.fecharRepeticao(false);
    expect(page.repetindo()).toBeNull();
    expect(repeatOptions.mock.calls.map(c => c[1])).toEqual(['A-1', 'C-3']);
  });

  it('Marcar todos escolhe todos os pedidos', () => {
    const { fixture, el } = abrir();
    botao(el, 'Marcar todos')!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.escolhidos()).toEqual(['A-1', 'B-2', 'C-3']);
  });
});

describe('Detalhe da campanha: ver no mapa (VEI-RD-193)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('liga o Ver no Mapa da campanha e o de cada pedido com peças', () => {
    const comPecas = pedido({ codigo: 'SIM-1', simulacao: true, podeAprovar: false,
      itens: [{ codigo: 'P1', suporte: null, endereco: 'Av. X', bairro: null, referencia: null, valor: 1 }] });
    const semPecas = pedido({ codigo: 'VAZIO', podeAprovar: false, itens: [] });
    // podeVerRelatorio continua false no BFF: o mapa não pode depender dele.
    const detalhe = { ...campanha([comPecas, semPecas]), podeVerRelatorio: false } as CampaignDetail;
    const fixture = montar({ detail: vi.fn().mockReturnValue(of(detalhe)) });
    const hrefs = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')]
      .filter(a => /ver no mapa/i.test(a.textContent ?? '')).map(a => decodeURIComponent(a.getAttribute('href') ?? ''));
    expect(hrefs).toEqual(['/mapa?campanha=UMC-5DFE', '/mapa?campanha=UMC-5DFE&pedido=SIM-1']);
  });
});

describe('Detalhe da campanha: visual do Figma (VEI-RD-196)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('agrupa por estado e cidade com peças e valor de cada grupo e nome do estado', () => {
    const grupos = agruparPedidos([
      pedido({ codigo: 'A', cidade: 'SÃO PAULO', pecas: 8, valor: 100 }),
      pedido({ codigo: 'B', cidade: 'SÃO PAULO', pecas: 2, valor: 50 }),
      pedido({ codigo: 'C', cidade: 'CAMPINAS', pecas: 3, valor: 10 }),
      pedido({ codigo: 'D', estado: 'RJ', cidade: 'RIO DE JANEIRO', pecas: 1, valor: 5 }),
    ]);
    expect(grupos.map(g => [g.estado, g.nome, g.pecas, g.valor])).toEqual([['SP', 'São Paulo', 13, 160], ['RJ', 'Rio de Janeiro', 1, 5]]);
    expect(grupos[0].cidades.map(c => [c.cidade, c.pecas, c.valor])).toEqual([['SÃO PAULO', 10, 150], ['CAMPINAS', 3, 10]]);
    expect(nomeEstado('Minas Gerais')).toBe('Minas Gerais');
  });

  it('pinta o status do pedido como no Figma', () => {
    expect(tomStatusPedido('Confirmado')).toBe('verde');
    expect(tomStatusPedido('Veiculado')).toBe('verde');
    expect(tomStatusPedido('Simulação')).toBe('cinza');
    expect(tomStatusPedido('Solicitado')).toBe('dourado');
    expect(tomStatusPedido('Itens indisponíveis')).toBe('vinho');
  });

  it('mostra as simulações no card de pendentes e esconde subtítulos que o BFF ainda não manda', () => {
    const detalhe = campanha([pedido({ podeAprovar: false }), pedido({ codigo: 'SIM', simulacao: true, status: 'Simulação', valor: 3100, podeAprovar: false })]);
    expect(valorSimulacoes(detalhe.pedidos)).toBe(3100);
    const el: HTMLElement = montar({ detail: vi.fn().mockReturnValue(of(detalhe)) }).nativeElement;
    const kpis = el.querySelector('.kpis')!.textContent ?? '';
    expect(kpis).toMatch(/Simulações: R\$\s?3\.100,00/);
    expect(kpis).not.toContain('Desc. Negociado');
    expect(kpis).not.toContain('Comissão de Agência');
    expect(el.textContent).not.toContain('Última atualização');
  });

  it('mostra desconto, comissão e última atualização quando o BFF mandar', () => {
    const detalhe = { ...campanha([pedido({ ultimaAtualizacao: '2026-07-20T10:00:00', podeAprovar: false })]),
      descontoNegociadoPercentual: 12, comissaoAgencia: 10840 } as CampaignDetail;
    const el: HTMLElement = montar({ detail: vi.fn().mockReturnValue(of(detalhe)) }).nativeElement;
    expect(el.textContent).toContain('Desc. Negociado: 12%');
    expect(el.textContent).toMatch(/Comissão de Agência: R\$\s?10\.840/);
    expect(el.textContent).toContain('Última atualização');
    expect(el.textContent).toContain('20 jul. 2026');
  });

  it('mostra valores em reais sempre com duas casas (VEI-RD-196e)', () => {
    const detalhe = { ...campanha([pedido({ valor: 125767.6, podeAprovar: false })]), pedidosPendentes: 125767.6, budgetTotal: 10000 } as CampaignDetail;
    const texto = (montar({ detail: vi.fn().mockReturnValue(of(detalhe)) }).nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toMatch(/R\$\s?125\.767,60/);
    expect(texto).toMatch(/R\$\s?10\.000,00/);
    expect(texto).not.toMatch(/125\.767,6(?!0)/);
  });

  it('abre e fecha o menu de ações do pedido', () => {
    const fixture = montar({ detail: vi.fn().mockReturnValue(of(campanha([pedido()]))) });
    const el: HTMLElement = fixture.nativeElement;
    const kebab = el.querySelector<HTMLButtonElement>('.kebab')!;
    const lista = () => el.querySelector<HTMLElement>('.menu__list')!;
    expect(lista().hidden).toBe(true);
    kebab.click(); fixture.detectChanges();
    expect(lista().hidden).toBe(false);
    expect(kebab.getAttribute('aria-expanded')).toBe('true');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); fixture.detectChanges();
    expect(lista().hidden).toBe(true);
  });
});
