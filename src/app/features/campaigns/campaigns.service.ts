import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AnuncianteDetalhe, AppClients, CampaignChecking, CampaignDetail, RepeatOptions, RepeatQuotes, RepeatResult, CampaignInput, CampaignSummary, ProductionFilter, ProductionRow, ArtMotivo, ArtLayout, CampaignArt, OrderDetail } from './campaign.models';

@Injectable({ providedIn: 'root' })
export class CampaignsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.bffUrl}/app/campaigns`;

  /** Carteira autorizada da sessão; o mesmo conjunto que filtra as campanhas. */
  clients() {
    return this.http.get<AppClients>(`${environment.bffUrl}/app/clients`);
  }

  /** VEI-RD-195: Detalhes do Anunciante; 404 fora da carteira vigente. */
  client(id: number) {
    return this.http.get<AnuncianteDetalhe>(`${environment.bffUrl}/app/clients/${id}`);
  }

  /** O cliente escolhido no gateway vai ao servidor; o front nunca filtra por nome/CNPJ. */
  list(clienteId: number | null) {
    const params = clienteId === null ? undefined : new HttpParams().set('clienteId', clienteId);
    return this.http.get<CampaignSummary[]>(this.base, { params });
  }

  detail(codigo: string) {
    return this.http.get<CampaignDetail>(`${this.base}/${encodeURIComponent(codigo)}`);
  }

  /** VEI-RD-69: Pedido Detalhe. */
  order(codigo: string, pedido: string) {
    return this.http.get<OrderDetail>(`${this.base}/${encodeURIComponent(codigo)}/pedidos/${encodeURIComponent(pedido)}`);
  }

  /** VEI-SUP-60: aprova o pedido confirmado pela exibidora; o BFF gera o PI. */
  approveOrder(codigo: string, pedido: string) {
    return this.http.post<{ codigo: string; status: string; pedidosInsercao: string[] }>(
      `${this.base}/${encodeURIComponent(codigo)}/pedidos/${encodeURIComponent(pedido)}/aprovar`, {});
  }

  /** VEI-RD-192: repetir o pedido em outros períodos (consultar, cotar e confirmar). */
  repeatOptions(codigo: string, pedido: string) {
    return this.http.get<RepeatOptions>(this.repeatUrl(codigo, pedido));
  }

  repeatQuote(codigo: string, pedido: string, periodos: string[]) {
    return this.http.post<RepeatQuotes>(`${this.repeatUrl(codigo, pedido)}/cotacao`, { periodos });
  }

  /** A mesma chave no reenvio não duplica pedido (o BFF deriva uma por período). */
  repeatConfirm(codigo: string, pedido: string, quoteIds: string[], idempotencyKey: string) {
    return this.http.post<RepeatResult>(this.repeatUrl(codigo, pedido),
      { quoteIds, termsAccepted: true, termsVersion: 'aurum-v1' }, { headers: { 'Idempotency-Key': idempotencyKey } });
  }

  private repeatUrl(codigo: string, pedido: string) {
    return `${this.base}/${encodeURIComponent(codigo)}/pedidos/${encodeURIComponent(pedido)}/repeticao`;
  }

  /** Criar reaproveita o POST que o mapa já usa (VEI-RD-68e). */
  create(input: CampaignInput, clientId: number | null) {
    return this.http.post<{ id: number; code: string; name: string }>(`${environment.bffUrl}/app/checkout/context/campaigns`,
      clientId === null ? input : { ...input, clientId });
  }

  update(codigo: string, input: CampaignInput) {
    return this.http.put<{ codigo: string; nome: string }>(`${this.base}/${encodeURIComponent(codigo)}`, input);
  }

  /** Aba Produção (VEI-RD-165): só peças desta exibidora. */
  production(codigo: string, filtro: ProductionFilter) {
    return this.http.get<ProductionRow[]>(`${this.base}/${encodeURIComponent(codigo)}/producao`,
      { params: new HttpParams().set('filtro', filtro) });
  }

  /** PDF gerado no BFF; vem como blob porque a chamada leva o token da sessão. */
  productionPdf(codigo: string, filtro: ProductionFilter) {
    return this.http.get(`${this.base}/${encodeURIComponent(codigo)}/producao/pdf`,
      { params: new HttpParams().set('filtro', filtro), responseType: 'blob' });
  }

  /** VEI-RD-190: PDF do pedido de inserção, o mesmo que a exibidora baixa no painel. */
  piPdf(codigo: string, pi: string) {
    return this.http.get(`${this.base}/${encodeURIComponent(codigo)}/pis/${encodeURIComponent(pi)}/pdf`,
      { responseType: 'blob' });
  }

  /** VEI-SUP-84: resumo da simulação (pontos, fotos e valores), o mesmo PDF do e-mail. */
  /** VEI-RD-199: checking da campanha (só fotos aprovadas desta exibidora), foto e PDF. */
  checking(codigo: string) {
    return this.http.get<CampaignChecking>(`${this.base}/${encodeURIComponent(codigo)}/checking`);
  }

  checkingPhoto(codigo: string, fotoId: number) {
    return this.http.get(`${this.base}/${encodeURIComponent(codigo)}/checking/fotos/${fotoId}`, { responseType: 'blob' });
  }

  checkingPdf(codigo: string) {
    return this.http.get(`${this.base}/${encodeURIComponent(codigo)}/checking/pdf`, { responseType: 'blob' });
  }

  summaryPdf(codigo: string, pedidos: string[]) {
    return this.http.get(`${this.base}/${encodeURIComponent(codigo)}/resumo/pdf`,
      { params: new HttpParams().set('pedidos', pedidos.join(',')), responseType: 'blob' });
  }

  /** Aba Arte Final (VEI-RD-166). */
  art(codigo: string) {
    return this.http.get<CampaignArt>(this.artUrl(codigo));
  }

  createMotivo(codigo: string, nome: string, descricao: string) {
    return this.http.post<ArtMotivo>(`${this.artUrl(codigo)}/motivos`, { nome, descricao });
  }

  deleteMotivo(codigo: string, id: number) {
    return this.http.delete<void>(`${this.artUrl(codigo)}/motivos/${id}`);
  }

  /** Eventos de progresso para a barra do upload. */
  uploadLayout(codigo: string, idMotivo: number, idFormato: number, file: File) {
    const form = new FormData();
    form.append('idMotivo', String(idMotivo));
    form.append('idFormato', String(idFormato));
    form.append('file', file, file.name);
    return this.http.post<ArtLayout>(`${this.artUrl(codigo)}/layouts`, form, { reportProgress: true, observe: 'events' });
  }

  deleteLayout(codigo: string, id: number) {
    return this.http.delete<void>(`${this.artUrl(codigo)}/layouts/${id}`);
  }

  downloadLayout(codigo: string, id: number) {
    return this.http.get(`${this.artUrl(codigo)}/layouts/${id}/arquivo`, { responseType: 'blob' });
  }

  private artUrl(codigo: string) {
    return `${this.base}/${encodeURIComponent(codigo)}/arte-final`;
  }
}
