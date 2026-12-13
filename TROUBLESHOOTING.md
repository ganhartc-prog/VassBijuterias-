# Resolução de Problemas — VASS-ACESSÓRIOS

## 1. Erro "Email ou acesso administrativo não autorizado" em `/admin/login`
- **Causa provável:** A conta autenticada não está ativa na lista de administradores, ou o email ainda não foi verificado (`emailVerified === false`), ou o método **Email/Palavra-passe** / **Google** não está configurado na Consola Firebase.
- **Solução:**
  1. Confirmar que iniciou sessão com `rotaao.inc@gmail.com` (única conta ativa durante testes).
  2. Confirmar que o endereço tem verificação de email confirmada no Firebase Authentication.
  3. Confirmar em **Firebase Console → Authentication → Settings → Authorized domains** que o domínio atual está autorizado.

## 2. Erro ao finalizar encomenda no Checkout
- **Causa provável:** Sessão sem internet, utilizador não autenticado, stock insuficiente para alguma peça ou pedido acima do limite de 20 unidades por artigo.
- **Solução:**
  1. Verificar se o dispositivo tem ligação ativa à internet (o checkout bloqueia submissões offline por segurança).
  2. Rever as quantidades no carrinho — o servidor valida o stock real antes de gerar o código `VASS-YYYY-XXXXX`.

## 3. Erro ao utilizar o VASS Creative Studio IA
- **Causa provável:** Falta da variável `GEMINI_API_KEY` (ou chave do fornecedor escolhido), limite mensal de 60 operações atingido, imagem acima de 5 MB ou tentativa de usar modelo pago (`allowPaidProviders: false`).
- **Solução:**
  1. Verificar os Secrets do ambiente (`GEMINI_API_KEY`, `HUGGINGFACE_API_KEY`, `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`).
  2. Clicar em **Testar Ligação** no painel do estúdio para ver o diagnóstico exato do adaptador sem gerar custos.

## 4. Imagens antigas em cache após atualização no telemóvel (PWA)
- **Causa provável:** Service Worker em atualização automática.
- **Solução:** Fechar e reabrir a aplicação instalada (a estratégia `autoUpdate` aplica a nova versão na reabertura) ou limpar dados do site no navegador.

## 5. Erro de permissões ao publicar para Firebase Storage
- **Causa provável:** Ficheiro `storage.rules` atualizado localmente ainda não publicado para o projeto `gen-lang-client-0172401259`, ou servidor configurado para armazenamento local.
- **Solução:** Executar `firebase deploy --only storage` ou manter `Armazenamento: Servidor Boutique (/uploads)` em **Configurações** (sem custos).
