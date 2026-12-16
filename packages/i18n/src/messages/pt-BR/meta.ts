/*
 * What a page says about itself outside the page: the browser tab, search
 * results and the preview a chat app draws for a shared link. Plain text, no
 * ICU arguments in what the head shows: it is written before any data has loaded.
 */
export const meta = {
  'meta.tagline': 'Sua pelada, organizada',
  'meta.description':
    'Lista de presença, times equilibrados, placar ao vivo, caixa e estatísticas da sua pelada em um só link. Ninguém do grupo precisa baixar nada.',

  'meta.privacy.title': 'Política de privacidade',
  'meta.privacy.description':
    'Que dados o app trata, para quê, com quem compartilha, por quanto tempo e como exercer seus direitos.',
  'meta.terms.title': 'Termos de uso',
  'meta.terms.description':
    'As regras para usar o app: sua conta, o que você publica, o dinheiro entre jogadores e os limites do serviço.',

  'meta.signIn.title': 'Entrar',
  'meta.signIn.confirm.title': 'Confirmar entrada',
  'meta.signIn.profile.title': 'Seu nome',
  'meta.signIn.claim.title': 'Vincular perfil',
  'meta.signIn.erasure.title': 'Apagar meus dados',
  'meta.agents.consent.title': 'Conectar assistente',
  'meta.app.title': 'Início',
  'meta.you.title': 'Você',
  'meta.you.stats.title': 'Suas estatísticas',
  'meta.profile.title': 'Meu perfil',
  'meta.discover.title': 'Descobrir',
  'meta.discover.description': 'Grupos, campeonatos, goleiros e quadras perto de você.',
  'meta.keeper.title': 'Agenda do goleiro',
  'meta.player.title': 'Jogador',
  'meta.venue.title': 'Local',
  'meta.league.title': 'Liga',

  'meta.group.description': 'O grupo: peladas, campeonatos, caixa, jogadores e estatísticas.',
  'meta.group.create.title': 'Novo grupo',
  'meta.group.overview.title': 'Visão geral do grupo',
  'meta.group.sessions.title': 'Peladas',
  'meta.group.competitions.title': 'Campeonatos',
  'meta.group.ledger.title': 'Caixa do grupo',
  'meta.group.roster.title': 'Jogadores',
  'meta.group.moves.title': 'Quem subiu e quem caiu',
  'meta.group.compare.title': 'Mano a mano',
  'meta.group.retrospective.title': 'Retrospectiva',
  'meta.group.abilities.title': 'Baralho de habilidades',
  'meta.group.about.title': 'Sobre o grupo',
  'meta.group.pelada.title': 'Pelada do grupo',

  'meta.session.description':
    'Um dia de pelada: quem vai, os times, as partidas, o placar e o caixa do dia.',
  'meta.session.overview.title': 'Pelada',
  'meta.session.board.title': 'Dia da pelada',
  'meta.session.scoreboard.title': 'Placar',
  'meta.session.players.title': 'Jogadores da pelada',
  'meta.session.teams.title': 'Times',
  'meta.session.team.title': 'Time',
  'meta.session.matches.title': 'Partidas',
  'meta.session.match.title': 'Partida',
  'meta.session.ledger.title': 'Caixa da pelada',
  'meta.session.keeper.title': 'Goleiro da pelada',
  'meta.session.media.title': 'Mídia',
  'meta.session.recap.title': 'Resenha',

  'meta.competition.description':
    'Campeonato: tabela, chave, jogos, artilharia e disciplina, atualizados a cada gol.',
  'meta.competition.create.title': 'Novo campeonato',
  'meta.competition.overview.title': 'Campeonato',
  'meta.competition.table.title': 'Tabela',
  'meta.competition.bracket.title': 'Chave',
  'meta.competition.games.title': 'Jogos',
  'meta.competition.game.title': 'Jogo',
  'meta.competition.schedule.title': 'Agenda',
  'meta.competition.teams.title': 'Times',
  'meta.competition.team.title': 'Time',
  'meta.competition.players.title': 'Jogadores do campeonato',
  'meta.competition.scorers.title': 'Artilharia',
  'meta.competition.stats.title': 'Estatísticas do campeonato',
  'meta.competition.format.title': 'Formato',
  'meta.competition.discipline.title': 'Disciplina',
  'meta.competition.rules.title': 'Regras',
  'meta.competition.history.title': 'Histórico',
  'meta.competition.ledger.title': 'Caixa do campeonato',
  'meta.competition.media.title': 'Mídia',

  'meta.public.competition.title': 'Campeonato',
  'meta.public.competition.description':
    'Tabela, jogos e artilharia do campeonato, ao vivo. Abra o link e acompanhe.',
  'meta.public.session.title': 'Pelada',
  'meta.public.session.description':
    'Quem é do grupo abre a pelada, com a lista, os times e o placar.',
  /* Built on the server from a championship's data (`lib/link-preview/preview.ts`). */
  'meta.share.competition.description': 'Tabela, jogos e artilharia ao vivo',
  'meta.share.competition.finished': 'Encerrado',
  'meta.share.competition.champion': 'Campeão',

  /*
   * The share cards (`lib/link-preview/cards.ts`): what a link shows in a chat
   * before anyone opens it. A card's kicker is its page's name, its headline is
   * drawn large, and its description is also the preview's text. They name no
   * group, person, score or amount: the reader may not be signed in.
   */
  'meta.card.session.description':
    'A lista de presença, os times e o placar do dia. Quem é do grupo abre e confirma.',
  'meta.card.session.headline': 'Quem vai?',
  'meta.card.invite.title': 'Convite',
  'meta.card.invite.headline': 'Bora jogar?',
  'meta.card.scoreboard.description':
    'O placar da pelada, atualizado a cada gol. Quem é do grupo acompanha ao vivo.',
  'meta.card.scoreboard.headline': 'Gol a gol',
  'meta.card.recap.description':
    'O resumo do dia: placares, artilheiros e destaques. Quem é do grupo abre e vê.',
  'meta.card.recap.headline': 'Como foi a pelada',
  'meta.card.stats.title': 'Estatísticas',
  'meta.card.stats.description':
    'Gols, assistências, vitórias e os rankings do grupo, para quem joga junto.',
  'meta.card.stats.headline': 'Quem é o craque?',
  'meta.card.media.title': 'Fotos e vídeos',
  'meta.card.media.description': 'As fotos e os vídeos do jogo, para quem estava lá.',
  'meta.card.media.headline': 'Os melhores lances',
  'meta.card.competition.headline': 'Tabela e jogos',
  'meta.card.teams.description':
    'Os times, os jogadores, as regras e a disciplina do campeonato. Entre para ver.',
  'meta.card.teams.headline': 'Times e regras',
  'meta.card.group.title': 'Grupo',
  'meta.card.group.headline': 'Nosso fut',
  'meta.card.ledger.title': 'Caixa',
  'meta.card.ledger.description':
    'Quem pagou, quem falta e para onde foi o dinheiro. Só quem participa vê.',
  'meta.card.ledger.headline': 'Contas em dia',
  'meta.card.player.description':
    'Jogos, gols e a trajetória de quem joga com você. Entre para ver o perfil.',
  'meta.card.player.headline': 'Ficha do jogador',
  'meta.card.venue.headline': 'Onde a bola rola',
  'meta.card.keeper.title': 'Goleiro',
  'meta.card.keeper.description': 'Peladas que precisam de goleiro e a agenda de quem defende.',
  'meta.card.keeper.headline': 'Vaga no gol',
  'meta.card.discover.headline': 'Tem jogo perto',
  'meta.invite.title': 'Convite para a pelada',
  'meta.invite.description':
    'Você foi chamado para a pelada. Confirme presença em um toque, sem baixar nada.',

  /* A venue's pages. */
  'meta.venue.description': 'O local: campos, preços, equipe, fotos e como chegar.',
  'meta.venue.agenda.title': 'Agenda do local',
  'meta.venue.courts.title': 'Campos e preços',
  'meta.venue.team.title': 'Equipe do local',
  'meta.venue.media.title': 'Fotos do local',

  'meta.dev.title': 'Índice de telas',
  'meta.dev.subjects.title': 'Prova dos assuntos',
  'meta.dev.outbox.title': 'Prova da fila de envio',
  'meta.dev.device.title': 'Prova do armazenamento no aparelho',
  'meta.dev.prefetch.title': 'Prova da leitura antecipada',
  'meta.catalog.title': 'Catálogo de componentes',
} as const
