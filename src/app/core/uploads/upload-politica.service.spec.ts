import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UploadPoliticaService } from './upload-politica.service';

describe('UploadPoliticaService (VEI-RD-156e)', () => {
  let svc: UploadPoliticaService; let http: HttpTestingController;
  const arquivo = (nome: string, bytes: number) => new File([new Uint8Array(bytes)], nome);

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(UploadPoliticaService); http = TestBed.inject(HttpTestingController);
  });

  it('usa a regra do BFF: formato novo aparece sem mudar o App', () => {
    expect(svc.validar('documento', arquivo('a.heic', 10))).toContain('PDF, JPG ou PNG');
    http.expectOne('/api/wl/uploads/politica').flush([{ tipo: 'documento', nome: 'Documento', extensoes: ['pdf', 'heic'],
      tiposMime: [], limiteBytes: 100, limiteMb: 1, formatos: 'PDF ou HEIC', aceita: '.pdf,.heic' }]);
    expect(svc.validar('documento', arquivo('a.HEIC', 10))).toBeNull();
    expect(svc.aceita('documento')).toBe('.pdf,.heic');
    expect(svc.ajuda('documento')).toBe('PDF ou HEIC · até 1 MB');
  });

  it('recusa extensão fora da regra, arquivo vazio e acima do limite', () => {
    http.expectNone('x'); svc.regra('documento'); http.expectOne('/api/wl/uploads/politica').flush([]);
    expect(svc.validar('documento', arquivo('a.docx', 10))).toContain('envie um arquivo');
    expect(svc.validar('documento', arquivo('a.pdf', 0))).toContain('vazio');
    expect(svc.validar('documento', arquivo('a.pdf', 10 * 1024 * 1024 + 1))).toContain('até 10 MB');
    expect(svc.validar('documento', arquivo('a.pdf', 10))).toBeNull();
  });
});
