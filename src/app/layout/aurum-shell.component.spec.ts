import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { SecureStorage } from '../core/auth/secure-storage';
import { CarteiraService } from '../core/carteira/carteira.service';
import { BrandingService } from '../core/branding/branding.service';
import { AppShellComponent } from './aurum-shell.component';

function links() {
  TestBed.configureTestingModule({
    imports: [AppShellComponent],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(AppShellComponent);
  fixture.detectChanges();
  return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav a')).map(a => a.textContent?.trim());
}

describe('Menu "Meus clientes" (VEI-RD-157e)', () => {
  afterEach(() => { localStorage.clear(); TestBed.resetTestingModule(); });

  it('aparece logo depois da entrada pela Prospecção, sem o usuário carregado', () => {
    SecureStorage.setToken(environment.tokenKey, 'cabecalho.corpo.assinatura-da-sessao-de-carteira');
    CarteiraService.marcarSessao('cabecalho.corpo.assinatura-da-sessao-de-carteira');
    expect(links()).toContain('Meus clientes');
  });

  it('não aparece sem a marca de carteira', () => {
    SecureStorage.setToken(environment.tokenKey, 'cabecalho.corpo.assinatura-de-login-comum');
    expect(links()).not.toContain('Meus clientes');
  });

  it('não aparece se outro login trocou o token', () => {
    CarteiraService.marcarSessao('cabecalho.corpo.assinatura-da-sessao-de-carteira');
    SecureStorage.setToken(environment.tokenKey, 'cabecalho.corpo.outro-token-de-outro-login');
    expect(links()).not.toContain('Meus clientes');
  });
});

describe('Header na sessão de Prospecção (VEI-SUP-44)', () => {
  afterEach(() => { localStorage.clear(); TestBed.resetTestingModule(); });

  function header() {
    TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('mostra o perfil e não o "Entrar" na sessão de carteira', () => {
    SecureStorage.setToken(environment.tokenKey, 'cabecalho.corpo.assinatura-da-sessao-de-carteira');
    CarteiraService.marcarSessao('cabecalho.corpo.assinatura-da-sessao-de-carteira');
    const { fixture, el } = header();
    expect(el.querySelector('.profile-button--guest')).toBeNull();
    const perfil = el.querySelector<HTMLButtonElement>('button.profile-button');
    expect(perfil).not.toBeNull();
    perfil!.click();
    fixture.detectChanges();
    expect(el.querySelector('.profile-logout')?.textContent?.trim()).toBe('Encerrar sessão');
  });

  it('sem sessão mostra o "Entrar"', () => {
    const { el } = header();
    expect(el.querySelector('.profile-button--guest')?.textContent?.trim()).toBe('Entrar');
  });
});

describe('Suporte pelo WhatsApp da exibidora (VEI-SUP-82)', () => {
  afterEach(() => { localStorage.clear(); TestBed.resetTestingModule(); });

  function suporte(whatsapp?: string) {
    TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const branding = TestBed.inject(BrandingService) as unknown as { state: { set(v: unknown): void } };
    branding.state.set({ nomeExibicao: 'Aurum', logoUrl: '/logo.svg', primaryColor: '#000', secondaryColor: '#111', accentColor: '#222', whatsapp });
    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('nav a'))
      .find(a => a.textContent?.trim() === 'Suporte');
  }

  it('abre o wa.me com o número da exibidora em nova aba', () => {
    const link = suporte('5511944774353');
    expect(link?.getAttribute('href')).toBe('https://wa.me/5511944774353');
    expect(link?.getAttribute('target')).toBe('_blank');
  });

  it('não mostra Suporte sem número configurado', () => {
    expect(suporte(undefined)).toBeUndefined();
  });

  it('não usa mais o e-mail da Veiculando', () => {
    expect(suporte('5511944774353')?.getAttribute('href')).not.toContain('mailto');
  });
});

describe('Cabeçalho ao abrir ou recarregar uma página logado (VEI-SUP-89)', () => {
  afterEach(() => { localStorage.clear(); TestBed.resetTestingModule(); });

  function montar() {
    TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
  }

  it('carrega o usuário e troca o "Entrar" pelo menu Campanhas e pelo perfil', () => {
    SecureStorage.setToken(environment.tokenKey, 'cabecalho.corpo.assinatura-de-login-comum');
    const { fixture, http, el } = montar();
    http.expectOne(r => r.url.endsWith('/app/auth/me')).flush({ id: 20, name: 'Campanha 67', email: 'teste@aurum.preview' });
    fixture.detectChanges();
    expect(el.querySelector('.profile-button--guest')).toBeNull();
    expect(Array.from(el.querySelectorAll('nav a')).map(a => a.textContent?.trim())).toContain('Campanhas');
  });

  it('sem token não chama /me', () => {
    const { http } = montar();
    http.expectNone(r => r.url.endsWith('/app/auth/me'));
  });

  it('na sessão de Prospecção não chama /me', () => {
    SecureStorage.setToken(environment.tokenKey, 'cabecalho.corpo.assinatura-da-sessao-de-carteira');
    CarteiraService.marcarSessao('cabecalho.corpo.assinatura-da-sessao-de-carteira');
    const { http } = montar();
    http.expectNone(r => r.url.endsWith('/app/auth/me'));
  });
});
