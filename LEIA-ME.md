# FANG // Field Assisted Navigation Gear

Aparelho tático dos operadores do Projeto 1.4.1 (protótipo da Jormungand, modificado para não vazar informação).

## Módulos
- **Chat:** canal do grupo, conversas privadas, grupos criados pelos jogadores, contatos NPC (o mestre fala como eles), transmissões com destaque, fotos e itens da ficha (código ⧉ da ficha, que o jogador recebe com ⇩ RECEBER). O mestre vê todas as conversas e pode falar em qualquer uma.
- **Log do grupo:** 6 Polos (Medicina, Tecnologia, Navegação, Combate, Inteligência, Logística) com notas E a S, hexágono, membros (operadores e recrutas), alocação por Polo e triagem dos recrutas criados pelos jogadores. A nota do Polo é a soma das notas de quem está nele dividida pelo número de vagas que o mestre definiu (vaga vazia conta zero); o efeito é narrativo (descrição por nível, editável pelo mestre).
- **Mapa:** imagem do mundo com grid hexagonal. É o mapa do mundo, então fica todo revelado para todos. O mestre marca colônias, missões, perigos e pontos de interesse, e posiciona o grupo. Um marcador pode ser secreto: aí só o mestre vê.

## Dois modos
- **Nuvem (Firebase):** é o modo do site publicado e dos apps. Cada ficha da tela de entrada é uma conta com senha; os dados ficam no Firestore e chegam em tempo real para todos.
- **Demonstração:** na prévia do Claude (que roda num iframe e não alcança o Firebase) ou com `?demo` no fim do endereço. Os dados ficam no aparelho e duas abas funcionam como dois aparelhos. Senha do mestre: a mesma do Modo Mestre da ficha.

## Configurar o Firebase (uma vez só)
Projeto: **projeto141-bd600** (configuração em `js/firebase-config.js`).
1. **Authentication > Sign-in method:** ativar Email/Password.
2. **Firestore Database:** criar em `southamerica-east1`, modo produção.
3. **Firestore Database > Rules:** apagar tudo, colar o conteúdo de `firestore.rules` e clicar em Publish.
4. **Conta do mestre:** em Authentication > Users > Add user, criar `mestre@fang141.app` com a senha do mestre. Copiar o **User UID** que aparece na lista.
5. **Marcar como mestre:** em Firestore Database > Data, Start collection `mestres`, Document ID = o User UID copiado, um campo qualquer (ex.: `ok` = true). Sem isso, a conta do mestre entra como se fosse jogador e não consegue mexer no mapa.
6. **Primeiro acesso:** no site publicado, toque 5 vezes no selo FANG da tela de entrada e entre com a senha do mestre. Isso cria o canal do grupo e os pontos de 2146 no mapa.

Os jogadores criam a própria ficha (codinome, nome, senha) na tela de entrada. Se um jogador esquecer a senha: apague a conta dele em Authentication > Users e a ficha em Firestore > users, e ele cria de novo.

## Arquivos
- `js/vendor/`: Firebase 10.14.1 (compat) guardado junto, para os apps funcionarem sem depender de CDN.
- `firestore.rules`: regras de acesso. É ele que impede jogador de ler conversa alheia, falar como NPC, se promover a mestre ou ver marcador secreto.

Nada da lore secreta vai no código: tudo o que o jogador não deve ver fica no banco e só aparece quando o mestre libera.
