import { CampaignDetail, CampaignOrderRow } from '../campaigns/campaign.models';
import { distanceMeters, focoDaCampanha, recommendationList, supportIcon } from './aurum-map.page';

describe('mapa Aurum', () => {
  it('filtra peças pela distância geográfica ao POI', () => {
    const poi = { latitude: -23.5505, longitude: -46.6333 };
    expect(distanceMeters(poi, poi)).toBe(0);
    expect(distanceMeters(poi, { latitude: -23.56, longitude: -46.64 })).toBeLessThan(5000);
    expect(distanceMeters(poi, { latitude: -23.7, longitude: -46.9 })).toBeGreaterThan(5000);
  });

  it('usa os ícones originais por tipo de suporte do Veiculando.Web', () => {
    expect(supportIcon('Painel LED')).toBe('icon_painel-led.png');
    expect(supportIcon('Abrigo de ônibus')).toBe('icon_abrigo-onibus.png');
    expect(supportIcon('Relógio urbano')).toBe('icon_relogio-rua.png');
    expect(supportIcon('Outdoor premium')).toBe('icon_outdoor-special.png');
    expect(supportIcon('Empena')).toBe('icon_empena.png');
  });

  it('mostra somente recomendadas na lista sem remover as outras do mapa até ativar o botão', () => {
    const points = [{ id: 1, recommended: true }, { id: 2, recommended: false }];
    expect(recommendationList(points as never, true).map(point => point.id)).toEqual([1]);
    expect(recommendationList(points as never, false).map(point => point.id)).toEqual([1, 2]);
  });
});

// VEI-RD-193: ver no mapa só as peças da campanha, de um pedido ou da simulação.
describe('foco do mapa na campanha', () => {
  const linha = (codigo: string, simulacao: boolean, pecas: string[]): CampaignOrderRow => ({
    estado: 'SP', cidade: 'MOGI DAS CRUZES', codigo, periodo: { codigo: 'B-50', dataInicio: '', dataFim: '' },
    status: simulacao ? 'Simulação' : 'Confirmado', simulacao, pecas: pecas.length, valor: 0,
    itens: pecas.map(c => ({ codigo: c, suporte: null, endereco: null, bairro: null, referencia: null, valor: 0 })),
  });
  const campanha = { codigo: 'UMC-5DFE', nome: 'UMC 2027', pedidos: [
    linha('SIM-1', true, ['P1', 'P2']), linha('SIM-2', true, ['P2', 'P3']), linha('PED-9', false, ['P4']),
  ] } as unknown as CampaignDetail;

  it('sem pedido, junta as peças de todos os pedidos da campanha sem repetir', () => {
    expect(focoDaCampanha(campanha, [])).toEqual({ campanha: 'UMC-5DFE', titulo: 'Campanha UMC 2027', codigos: ['P1', 'P2', 'P3', 'P4'] });
  });

  it('com um pedido, só as peças dele e o tipo no título', () => {
    expect(focoDaCampanha(campanha, ['SIM-1'])).toEqual({ campanha: 'UMC-5DFE', titulo: 'Simulação SIM-1 · UMC 2027', codigos: ['P1', 'P2'] });
    expect(focoDaCampanha(campanha, ['PED-9'])?.titulo).toBe('Pedido PED-9 · UMC 2027');
  });

  it('com a simulação em vários pedidos (uma por cidade e período), junta todos', () => {
    const foco = focoDaCampanha(campanha, ['SIM-1', 'SIM-2']);
    expect(foco?.titulo).toBe('Simulação com 2 pedidos · UMC 2027');
    expect(foco?.codigos).toEqual(['P1', 'P2', 'P3']);
  });

  it('pedido que não é da campanha não abre foco', () => {
    expect(focoDaCampanha(campanha, ['OUTRO'])).toBeNull();
  });
});
