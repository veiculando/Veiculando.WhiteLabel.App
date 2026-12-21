import { taglinePara } from './auth-layout.component';

// VEI-RD-203: frase do cabeçalho vinho no celular, uma por tela (Figma mobile).
describe('frase do cabeçalho das telas de acesso', () => {
  it('muda por tela e ignora query string', () => {
    expect(taglinePara('/login')).toBe('Sua marca no espaço que importa.');
    expect(taglinePara('/cadastre-se')).toBe('Comece a anunciar em minutos.');
    expect(taglinePara('/esqueci-senha?token=x')).toBe('Recupere o acesso à sua conta.');
    expect(taglinePara('/confirmar-email')).toBe('Só mais um passo para continuar.');
    expect(taglinePara('/convite/abc')).toBe('Sua marca no espaço que importa.');
  });
});
