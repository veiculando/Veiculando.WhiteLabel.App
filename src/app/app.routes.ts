import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { minhasCampanhasGuard } from './features/campaigns/minhas-campanhas.guard';
import { AuthLayoutComponent } from './layout/auth-layout.component';
import { AppShellComponent } from './layout/aurum-shell.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'mapa' },
  {
    path: '', component: AuthLayoutComponent, children: [
      { path: 'login', loadComponent: () => import('./features/auth/login.page').then(m => m.LoginPage) },
      { path: 'cadastre-se', loadComponent: () => import('./features/auth/register.page').then(m => m.RegisterPage) },
      { path: 'esqueci-senha', loadComponent: () => import('./features/auth/forgot-password.page').then(m => m.ForgotPasswordPage) },
      { path: 'confirmar-email', loadComponent: () => import('./features/onboarding/email-confirmation.page').then(m => m.EmailConfirmationPage) },
      { path: 'tipo-conta', loadComponent: () => import('./features/onboarding/account-type.page').then(m => m.AccountTypePage) },
      { path: 'consulta-cnpj', loadComponent: () => import('./features/onboarding/company-lookup.page').then(m => m.CompanyLookupPage) },
      { path: 'onboarding/:tipo', loadComponent: () => import('./features/onboarding/onboarding.page').then(m => m.OnboardingPage) },
      { path: 'kyc-status', loadComponent: () => import('./features/onboarding/kyc-status.page').then(m => m.KycStatusPage) },
      { path: 'convite/:token', loadComponent: () => import('./features/onboarding/invitation.page').then(m => m.InvitationPage) },
      // VEI-RD-83: o operador da Exibidora abre esta rota em nova aba. O token
      // chega por postMessage, nunca pela URL.
      { path: 'prospeccao/entrar', loadComponent: () => import('./features/auth/prospeccao-entrar.page').then(m => m.ProspeccaoEntrarPage) },
    ],
  },
  {
    // Explorar, selecionar e revisar o carrinho são públicos. A autenticação
    // só é exigida quando o usuário pede cotação ou finaliza a compra.
    path: '', component: AppShellComponent, children: [
      { path: 'pecas/:codigo', loadComponent: () => import('./features/inventory/aurum-piece.page').then(m => m.AurumPiecePage) },
      // VEI-RD-157e: carteira da vendedora na Prospecção; o BFF recusa fora dela.
      { path: 'meus-clientes', loadComponent: () => import('./features/carteira/meus-clientes.page').then(m => m.MeusClientesPage) },
      { path: 'pedidos/sucesso', loadComponent: () => import('./features/checkout/aurum-success.page').then(m => m.AurumSuccessPage) },
      // VEI-RD-67: Minhas Campanhas decide entre painel e gateway pelo GET /app/clients.
      { path: 'anunciante/clientes/novo', canActivate: [authGuard], loadComponent: () => import('./features/anunciantes/adicionar-anunciante.page').then(m => m.AdicionarAnunciantePage) },
      { path: 'anunciante/clientes', canActivate: [authGuard], loadComponent: () => import('./features/campaigns/clients-gateway.page').then(m => m.ClientsGatewayPage) },
      // VEI-RD-195: depois de clientes/novo, para "novo" não cair aqui.
      { path: 'anunciante/clientes/:id', canActivate: [authGuard], loadComponent: () => import('./features/anunciantes/anunciante-detalhe.page').then(m => m.AnuncianteDetalhePage) },
      { path: 'anunciante/campanhas', canActivate: [authGuard, minhasCampanhasGuard], runGuardsAndResolvers: 'paramsOrQueryParamsChange', loadComponent: () => import('./features/campaigns/campaigns.page').then(m => m.CampaignsPage) },
      // VEI-SUP-62: o checkout abre por cima do mapa, como o carrinho. Mapa e checkout
      // compartilham o mesmo componente pai, então o mapa não é recriado ao alternar.
      { path: '', loadComponent: () => import('./features/inventory/aurum-map.page').then(m => m.AurumMapPage), children: [
        { path: 'mapa', children: [] },
        { path: 'checkout', loadComponent: () => import('./features/checkout/aurum-checkout.page').then(m => m.AurumCheckoutPage) },
      ] },
      { path: 'anunciante/campanhas/campanha/:codigo/pedido/:pedido', canActivate: [authGuard], loadComponent: () => import('./features/campaigns/order-detail.page').then(m => m.OrderDetailPage) },
      { path: 'anunciante/campanhas/campanha/:codigo', canActivate: [authGuard], loadComponent: () => import('./features/campaigns/campaign-detail.page').then(m => m.CampaignDetailPage) },
    ],
  },
  { path: '**', redirectTo: 'mapa' },
];
