/*
 * The privacy policy (`/privacidade`), written from what the system does
 * (docs/architecture.md sections 6 to 10, docs/backend.md "Sign-in",
 * docs/operations.md "What is kept"). Named only by the page's own module, so
 * the area loads with that page and never in another page's first script.
 * `<b>` marks emphasis; the two `controller` messages are placeholders the
 * owner fills in before the policy is published.
 */
export const privacy = {
  'privacy.kicker': 'Privacidade',
  'privacy.title': 'Política de privacidade',
  'privacy.updated': 'Última alteração: 8 de dezembro de 2026',
  'privacy.back': 'Ir para o app',
  'privacy.contents': 'Nesta página',
  /** Read after a section's "#" link by a screen reader. */
  'privacy.anchor': 'Link para esta seção',
  'privacy.toTop': 'Voltar ao topo',

  'privacy.summary.title': 'Em resumo',
  'privacy.summary.1':
    'O app organiza peladas e campeonatos de grupos de futebol amador: lista de presença, times, placar, caixa e estatísticas.',
  'privacy.summary.2':
    'Guardamos o que você e os organizadores do seu grupo registram no app, e o nome, o email e a foto da sua conta Google quando você entra.',
  'privacy.summary.3':
    'Não vendemos dados, não mostramos anúncios e não usamos ferramentas de análise de terceiros. Os únicos cookies servem para você entrar.',
  'privacy.summary.4':
    'O que é do grupo fica com o grupo. Fora dele, só a página pública de um campeonato mostra nomes, e nunca o de um menor de idade.',
  'privacy.summary.5':
    'Menores de 12 anos não podem criar conta. De 12 a 17 anos, a conta tem limites para proteger a pessoa.',
  'privacy.summary.6':
    'Você pode pedir para ver, corrigir ou apagar seus dados escrevendo para o contato abaixo.',

  'privacy.who.title': 'Quem cuida dos seus dados',
  'privacy.who.body':
    'O responsável pelos seus dados (o controlador, nos termos da Lei Geral de Proteção de Dados, a LGPD) é:',
  'privacy.who.controller': 'Controlador',
  'privacy.who.contact': 'Contato para assuntos de privacidade',
  /* Placeholders: the owner fills these in. Never a real name or address in the code before that. */
  'privacy.controller.name': '[A PREENCHER: nome do controlador]',
  'privacy.controller.email': '[A PREENCHER: email de contato]',
  'privacy.who.groups':
    'Cada grupo é organizado pelos próprios organizadores, que decidem quem entra e o que registram sobre as peladas. Para dúvidas sobre o que foi registrado no seu grupo, você também pode falar direto com eles.',

  'privacy.what.title': 'O que guardamos',
  'privacy.what.signIn.title': 'Quando você entra',
  'privacy.what.signIn.1':
    'Da sua conta Google: nome, email e foto do perfil. Pedimos só isso ao Google (os acessos "openid", "email" e "profile"). A foto do Google fica guardada com a conta, mas não vira a sua foto no app.',
  'privacy.what.signIn.2':
    'Ao criar a conta, sua data de nascimento, para saber sua faixa de idade. A data de um adulto é guardada; a de quem tem de 12 a 17 anos, não (veja "Menores de idade").',
  'privacy.what.signIn.3':
    'De cada aparelho em que você entra: o navegador, o sistema e o endereço de internet (IP) no momento da entrada, para você ver e encerrar suas sessões.',
  'privacy.what.signIn.4':
    'Não guardamos senha (não existe senha no app) nem as chaves de acesso que o Google nos entrega.',
  'privacy.what.group.title': 'O que é registrado sobre você no grupo',
  'privacy.what.group.body':
    'Os organizadores, e em parte os outros participantes, registram no app:',
  'privacy.what.group.1':
    'Seu perfil: nome, sobrenome, apelido, posições, pé preferido, altura, peso, nacionalidade, clube e foto, quando alguém preenche.',
  'privacy.what.group.2':
    'Sua participação: presença e respostas às peladas, times em que jogou, e os lances das partidas (gols, assistências, cartões e momentos como uma defesa ou uma lesão).',
  'privacy.what.group.3':
    'Avaliações: notas e atributos dados pelos organizadores, e as avaliações que outros jogadores fazem de você depois de jogarem juntos.',
  'privacy.what.group.4':
    'Fotos e vídeos das peladas e campeonatos, com as pessoas marcadas neles.',
  'privacy.what.group.5':
    'O caixa do grupo: quanto você deve, quanto pagou e os comprovantes enviados.',
  'privacy.what.yours.title': 'O que só você coloca',
  'privacy.what.yours.1':
    'Seus contatos (WhatsApp, telefone, Instagram), cada um com quem pode ver: ninguém, seus grupos ou a rede de jogadores.',
  'privacy.what.yours.2':
    'Seu código de jogador, que você cria e troca quando quiser, para alguém de fora dos seus grupos achar você.',
  'privacy.what.tech.title': 'Registros técnicos',
  'privacy.what.tech.1':
    'Cada alteração feita no app (quem fez, o quê e quando), como histórico para auditoria.',
  'privacy.what.tech.2':
    'Erros e pedidos recusados, e medidas de desempenho das páginas, para corrigir problemas. Esses registros identificam o jogador por um código, nunca pelo nome.',

  'privacy.added.title': 'Quando alguém cadastra você antes',
  'privacy.added.1':
    'Um organizador pode criar o seu perfil no grupo antes de você entrar no app, para registrar presença, times e jogos. Esse perfil fica com o que o grupo registrou, mesmo que você nunca entre.',
  'privacy.added.2':
    'Para assumir esse perfil, peça a um organizador do grupo um link de vínculo. O link vale por 7 dias, funciona uma vez, e quem abre e entra passa a ser aquele perfil, com o histórico dele. Uma conta nunca é ligada a um perfil só porque o email é parecido.',
  'privacy.added.3':
    'Se um perfil foi criado em seu nome sem você querer, ou se algo nele está errado, fale com um organizador do grupo ou escreva para o contato acima. Ainda não há um botão para isso dentro do app.',

  'privacy.why.title': 'Para que usamos e com que base',
  'privacy.why.body':
    'Usamos os dados só para fazer o app funcionar para você e para o seu grupo. Não vendemos dados, não mostramos anúncios e não fazemos perfis para terceiros.',
  'privacy.why.1':
    '<b>Para prestar o serviço</b> (LGPD, art. 7º, V): sua conta, os grupos, as peladas, os times, o placar, as estatísticas e o caixa.',
  'privacy.why.2':
    '<b>Pelo interesse legítimo do grupo e seu</b> (art. 7º, IX): o que os organizadores registram sobre quem joga, as avaliações entre jogadores, as fotos e vídeos das peladas, e os registros de segurança e de auditoria.',
  'privacy.why.3':
    '<b>Para cumprir a lei</b> (art. 7º, II): guardar registros de acesso quando a lei exigir e responder a pedidos de autoridades.',
  'privacy.why.4':
    'Um momento de lesão registrado numa partida pode revelar algo sobre a sua saúde. Ele aparece só para o grupo e serve só para contar o jogo.',

  'privacy.see.title': 'Quem vê o quê',
  'privacy.see.1':
    '<b>As pessoas do seu grupo</b> veem as peladas, os times, os jogos, as estatísticas e o seu perfil no grupo.',
  'privacy.see.2':
    '<b>Os organizadores</b> veem também quem avaliou quem, as afinidades entre jogadores e o caixa inteiro. Do caixa, os outros veem o que o grupo decidir: só os próprios lançamentos, também os gastos do grupo, ou tudo.',
  'privacy.see.3':
    '<b>As avaliações</b> são anônimas para os jogadores: só aparece a média, e só depois de três pessoas avaliarem.',
  'privacy.see.4': '<b>Seus contatos</b> aparecem só para quem você escolheu.',
  'privacy.see.5':
    '<b>Fora do grupo</b>, ninguém vê nada, com duas exceções. A página pública de um campeonato mostra o campeonato, os jogos, os resultados e o nome dos jogadores adultos, sem foto nem nada além do nome. E um link de pelada compartilhado numa conversa mostra só o nome da pelada e o do app.',
  'privacy.see.6':
    'Hoje o app é só para convidados. Essas regras valem nas telas, e a separação completa por grupo no servidor ainda está sendo terminada: até lá, quem tem conta pode tecnicamente ler mais do que as telas mostram.',

  'privacy.minors.title': 'Menores de idade',
  'privacy.minors.1': 'Menores de 12 anos não podem criar conta.',
  'privacy.minors.2':
    'De 12 a 17 anos, a pessoa entra como menor de idade, e o app protege essa conta: a data de nascimento não é guardada; ninguém acha a pessoa em buscas; não há foto de perfil; contatos não são guardados; ela não é marcada em fotos e vídeos; só os organizadores a avaliam e veem essas avaliações; o nome não aparece em páginas públicas; e ela não pode conectar um assistente.',
  'privacy.minors.3':
    'Um perfil criado por um organizador ainda não tem como ser marcado como de menor. Organizadores não devem cadastrar menores de 18 anos por conta própria. Se isso aconteceu, escreva para o contato acima.',

  'privacy.where.title': 'Onde os dados ficam e quem nos ajuda',
  'privacy.where.body': 'Os dados ficam em serviços contratados que os processam só para nós:',
  'privacy.where.1': '<b>Vercel</b>: hospeda o site e o servidor do app, em São Paulo.',
  'privacy.where.2':
    '<b>Neon</b>: guarda o banco de dados, com fotos e vídeos dentro dele, na Amazon Web Services em São Paulo.',
  'privacy.where.3': '<b>Google</b>: confirma quem você é quando você entra com a conta Google.',
  'privacy.where.4':
    '<b>Resend</b>: envia o email com o link de entrada, quando a entrada por email estiver ligada (hoje não está).',
  'privacy.where.5':
    '<b>OpenStreetMap e OpenFreeMap</b>: quando você procura o endereço de um local ou abre um mapa, seu navegador pede a eles o endereço digitado ou as imagens do mapa.',
  'privacy.where.transfer':
    'Algumas dessas empresas ficam fora do Brasil e podem tratar dados no exterior, sempre para prestar o serviço e com as garantias que a LGPD pede.',

  'privacy.keep.title': 'Por quanto tempo',
  'privacy.keep.1':
    '<b>Sua conta e o que o grupo registrou</b>: enquanto o app existir ou até você pedir para apagar.',
  'privacy.keep.2':
    '<b>Apagar dentro do app esconde, não apaga</b>: uma pelada, um campeonato ou um grupo apagado some das telas, mas continua guardado, para poder ser recuperado e para que as contas do caixa continuem certas.',
  'privacy.keep.3':
    '<b>O histórico de alterações</b> é guardado sem prazo, como registro de auditoria.',
  'privacy.keep.4': '<b>Erros, pedidos recusados e medidas de desempenho</b>: 30 dias.',
  'privacy.keep.5':
    '<b>Sessões</b>: 60 dias a partir da entrada, ou até você encerrar. Links de vínculo: 7 dias. Links de entrada por email: 10 minutos.',
  'privacy.keep.6':
    '<b>Cópias de segurança</b>: o banco de dados guarda o próprio histórico de mudanças por algumas horas, para recuperação em caso de falha.',

  'privacy.cookies.title': 'Cookies e o que fica no seu aparelho',
  'privacy.cookies.1':
    'Usamos só cookies necessários para você entrar: o da sua sessão, um que diz ao app qual jogador está usando aquele navegador, e outros que duram minutos durante a entrada (para voltar à página em que você estava, por exemplo).',
  'privacy.cookies.2':
    'O navegador também guarda preferências suas, como tema claro ou escuro, tamanho dos painéis e o último grupo aberto. Isso fica só no seu aparelho.',
  'privacy.cookies.3':
    'Não há cookies de anúncios, de redes sociais ou de ferramentas de análise de terceiros.',

  'privacy.rights.title': 'Seus direitos',
  'privacy.rights.body': 'Pela LGPD (art. 18), você pode pedir:',
  'privacy.rights.1': 'confirmação de que tratamos seus dados, e acesso a eles;',
  'privacy.rights.2': 'correção de dados incompletos, errados ou desatualizados;',
  'privacy.rights.3':
    'anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desacordo com a lei;',
  'privacy.rights.4': 'portabilidade dos seus dados;',
  'privacy.rights.5': 'informação sobre com quem compartilhamos seus dados;',
  'privacy.rights.6': 'revisão de decisões tomadas só de forma automática;',
  'privacy.rights.7': 'oposição a um tratamento que você considere irregular.',
  'privacy.rights.how':
    'Para isso, escreva para o contato no começo desta página. Respondemos em até 15 dias. Apagar ou anonimizar dados ainda é feito por nós, a pedido, e não por um botão no app. Algumas coisas não podem sumir de vez, como lançamentos do caixa que outras pessoas precisam para fechar as contas; nesse caso, tiramos o que identifica você.',
  'privacy.rights.app':
    'No próprio app você já pode corrigir seu perfil e seus contatos, encerrar sessões em outros aparelhos e desconectar assistentes, na página de entrada.',
  'privacy.rights.anpd':
    'Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).',

  'privacy.agents.title': 'Assistentes conectados',
  'privacy.agents.body':
    'Você pode conectar um assistente de inteligência artificial à sua conta. Ele age com as mesmas permissões que você e só enquanto você permitir; o que ele faz fica no histórico como feito por você. Desconecte quando quiser na página de entrada. Menores de idade não podem conectar assistentes.',

  'privacy.changes.title': 'Mudanças nesta política',
  'privacy.changes.body':
    'Quando esta política mudar, a data no topo muda junto. Se a mudança for importante, avisamos no app antes de ela valer.',
} as const
