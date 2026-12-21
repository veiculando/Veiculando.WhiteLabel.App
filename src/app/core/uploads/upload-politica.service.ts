import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

export type TipoUpload = 'foto-peca' | 'checking' | 'arte-final' | 'documento';

export interface RegraUpload {
  tipo: TipoUpload; nome: string; extensoes: string[]; tiposMime: string[];
  limiteBytes: number; limiteMb: number; formatos: string; aceita: string;
}

/** Usada só até a resposta do BFF chegar (ou se ela falhar). O BFF é quem manda. */
const PADRAO: Record<TipoUpload, RegraUpload> = {
  'foto-peca': regra('foto-peca', 'Foto da peça', 10, ['jpg', 'jpeg', 'png', 'webp'], 'JPG, PNG ou WEBP'),
  checking: regra('checking', 'Foto de checking', 10, ['jpg', 'jpeg', 'png', 'webp'], 'JPG, PNG ou WEBP'),
  'arte-final': regra('arte-final', 'Arte final', 25, ['pdf', 'mp4'], 'PDF ou MP4'),
  documento: regra('documento', 'Documento', 10, ['pdf', 'jpg', 'jpeg', 'png'], 'PDF, JPG ou PNG'),
};

function regra(tipo: TipoUpload, nome: string, mb: number, extensoes: string[], formatos: string): RegraUpload {
  return { tipo, nome, extensoes, tiposMime: [], limiteBytes: mb * 1024 * 1024, limiteMb: mb, formatos,
    aceita: extensoes.map(e => '.' + e).join(',') };
}

/**
 * VEI-RD-156e: formatos e limite de cada tipo de arquivo, lidos de `GET /api/wl/uploads/politica`
 * (a PoliticaUpload do Core). Um formato novo na regra aparece nas telas sem mudar o App.
 */
@Injectable({ providedIn: 'root' })
export class UploadPoliticaService {
  private readonly http = inject(HttpClient);
  private readonly regras = signal<Record<TipoUpload, RegraUpload>>(PADRAO);
  private carregou = false;

  regra(tipo: TipoUpload): RegraUpload {
    this.carregar();
    return this.regras()[tipo];
  }

  /** Valor do `<input accept>`. */
  aceita(tipo: TipoUpload): string { return this.regra(tipo).aceita; }

  /** Texto de ajuda: "PDF, JPG ou PNG · até 10 MB". */
  ajuda(tipo: TipoUpload): string { const r = this.regra(tipo); return `${r.formatos} · até ${r.limiteMb} MB`; }

  /** Mensagem de erro, ou null se o arquivo pode ir. O servidor confere de novo pelo conteúdo. */
  validar(tipo: TipoUpload, arquivo: File): string | null {
    const r = this.regra(tipo);
    const ext = (arquivo.name.split('.').pop() ?? '').toLowerCase();
    if (!arquivo.name.includes('.') || !r.extensoes.includes(ext)) return `${r.nome}: envie um arquivo ${r.formatos}.`;
    if (arquivo.size === 0) return `${r.nome}: o arquivo está vazio.`;
    if (arquivo.size > r.limiteBytes) return `${r.nome}: o arquivo tem de ter até ${r.limiteMb} MB.`;
    return null;
  }

  private carregar() {
    if (this.carregou) return;
    this.carregou = true;
    this.http.get<RegraUpload[]>(`${environment.bffUrl}/uploads/politica`).subscribe({
      next: lista => this.regras.update(atual => {
        const novo = { ...atual };
        for (const r of lista ?? []) if (r?.tipo in novo) novo[r.tipo] = r;
        return novo;
      }),
      error: () => { /* fica o padrão; o servidor valida de qualquer jeito */ },
    });
  }
}
