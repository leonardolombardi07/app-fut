/* The drawers that make something new: a player, a pelada, a championship. */
export const create = {
  'create.startFrom': 'Começar de',

  'person.firstName': 'Nome',
  'person.lastName': 'Sobrenome',
  'person.lastName.hint': 'Opcional.',
  'person.firstName.error': 'Digite o nome.',
  'person.displayName': 'Como é chamado no grupo',
  'person.displayName.hint': 'Ex.: Rafa. Sem isso, aparece nome e sobrenome.',
  'person.skillMoves': 'Talento',
  'person.club': 'Time',
  'person.club.hint': 'Onde joga fora do grupo, se joga.',

  'create.player.position': 'Posição',
  'create.player.sameName': 'Já tem {name} no grupo. Se for outra pessoa, diferencie pelo nome.',
  'create.player.attributes': 'Atributos',
  'create.player.attributes.hint':
    'Opcional. Sem nota, o jogador entra sem avaliação e pode ser avaliado depois.',
  'create.player.playstyles': 'Habilidades',
  'create.player.playstyles.hint':
    'Opcional. Até {limit}: as mais comuns para a posição vêm primeiro, ou crie uma só deste jogador. Não entram na nota.',
  'create.player.copy.title': 'Copiar atributos de',
  'create.player.more': 'Mais sobre o jogador',
  'create.player.copy.hint':
    'Escolha alguém parecido, compare e copie os atributos. Depois ajuste o que for diferente.',
  'create.player.copy.searchPlaceholder': 'Busque alguém parecido no grupo',
  'create.player.copy.none': 'Ninguém no grupo tem atributos ainda.',
  'create.player.copy.overallAs': 'Geral como {position}',
  'create.player.copy.theirs': '{name}',
  'create.player.copy.yours': 'Novo',
  'create.player.copy.apply': 'Copiar de {name}',
  'create.player.copy.applied': 'Copiado de {name}. Ajuste o que for diferente.',
  'create.player.submitAnother': 'Adicionar e cadastrar outro',
  'create.player.added': '{name} entrou no grupo. Pode adicionar o próximo.',

  'create.session.description':
    'Já vem com o próximo dia de sempre. Comece de outra pelada para copiar local, horário e regras.',
  'create.session.from.usualTitle': 'Começar de um dia de sempre',
  'create.session.from.pastTitle': 'Ou copiar uma pelada recente',
  'create.session.from.usual': '{weekday}, {time}',
  'create.session.from.previous': 'Anteriores',
  'create.session.from.next': 'Próximas',
  'create.session.from.past': 'Como a de {date}',
  'create.session.from.pastNamed': 'Como {name}',
  'create.session.day': 'Dia',
  'create.session.time': 'Início',
  'create.session.rules': 'Como se joga',
  'create.session.details': 'Vagas e custo',
  'create.session.cost': 'Custo do campo (R$)',
  'create.session.cost.hint': 'Opcional. No fim do dia, dá para dividir entre quem foi.',
  'create.session.cost.caixa':
    'Opcional. Entra nas despesas desta pelada, dividido entre quem foi.',
  'create.session.cost.help':
    'Este valor entra nas despesas desta pelada como o campo, pago pelo caixa e dividido entre quem foi. Até o fim do dia ele aparece como previsto; ao encerrar a pelada, é lançado sozinho.',
  'create.session.capacity.help':
    'Começa com dois times completos e dois reservas, seguindo os jogadores por time. Quem confirmar depois das vagas entra na espera.',
  'create.session.cost.error': 'Digite um valor, como 150,00.',
  'create.session.capacity.limited': 'Limite de vagas',
  'create.session.capacity.limitedHint': 'Quem responder depois do limite entra na espera.',
  'create.session.capacity.open': 'Sem limite: todo mundo que confirmar joga.',
  'create.session.capacity.less': 'Uma vaga a menos',
  'create.session.capacity.more': 'Uma vaga a mais',
  'create.session.minutes.less': 'Um minuto a menos',
  'create.session.minutes.more': 'Um minuto a mais',

  'create.championship.description':
    'O mínimo para começar. Times, datas e regras se ajustam depois, dentro do campeonato.',
  'create.championship.fresh': 'Do zero',
  'create.championship.from': 'Como {name}',
  'create.championship.venue': 'Local',
  'create.championship.venue.none': 'Sem local fixo',
  'create.championship.copied': 'O formato de {name}',
  'create.championship.copied.description': 'As mesmas fases, do jeito que foram montadas.',
  'create.championship.format.change': 'Trocar',
  'create.championship.format.title': 'Escolher o formato',
  'create.championship.format.description':
    'Cada formato já vem do tamanho de {teams} times. Dá para ajustar depois, no campeonato.',
  'create.championship.format.search': 'Buscar formato',
  'create.championship.format.searchPlaceholder': 'Liga, mata-mata, grupos...',
  'create.championship.format.none': 'Nenhum formato com esse nome.',
  'create.championship.custom': 'Montar o formato fase por fase',
  'create.championship.rules': 'Como se joga',
} as const
