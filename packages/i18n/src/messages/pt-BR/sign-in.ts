/*
 * Signing in (real API only): the entry page, the email it sends, saying
 * one's name, claiming a profile an organizer made, and the devices signed
 * in. The base register throughout: this is about trust, nothing playful.
 */
export const signIn = {
  'signIn.title': 'Entrar',
  /* One per set of ways in the server offers (`ways`): a sentence never names a way that is not there. */
  'signIn.description.email': 'Receba no seu email um link para entrar. Não precisa de senha.',
  'signIn.description.accounts': 'Entre com uma conta que você já tem. Não precisa de senha.',
  'signIn.description.both': 'Use seu email ou uma conta que você já tem. Não precisa de senha.',
  'signIn.email.label': 'Email',
  'signIn.email.help':
    'Mandamos um link para esse endereço. Ele vale por 10 minutos e funciona uma vez. Seu email não aparece para ninguém no app.',
  'signIn.email.send': 'Receber link de acesso',
  'signIn.email.sending': 'Enviando...',
  'signIn.email.invalid': 'Confira o endereço: falta alguma coisa.',
  'signIn.or': 'ou',
  'signIn.provider': 'Entrar com {name}',
  'signIn.sent.title': 'Confira seu email',
  'signIn.sent.body':
    'Se {email} puder entrar, um link chega em instantes. Abra-o neste ou em outro aparelho.',
  'signIn.sent.spam': 'Não chegou? Veja a caixa de spam ou peça de novo.',
  'signIn.sent.again': 'Pedir outro link',
  'signIn.sent.wait': 'Pedir outro link em {seconds} s',
  'signIn.sent.other': 'Usar outro endereço',
  'signIn.unavailable': 'Não é possível entrar por aqui agora. Fale com quem cuida do app.',
  'signIn.failed': 'Não deu para continuar. Tente de novo em instantes.',
  'signIn.limited': 'Muitas tentativas. Espere um minuto e tente de novo.',
  /** `again` is `email` when this page offers a new emailed link. */
  'signIn.error.link':
    'Esse link já foi usado, venceu ou não está completo. {again, select, email {Peça um novo abaixo.} other {Entre de novo abaixo.}}',
  'signIn.error.provider':
    'Não deu para entrar por essa conta. Se você já entrou antes, entre do mesmo jeito daquela vez.',
  'signIn.error.session': 'Sua entrada não foi concluída. Tente de novo.',
  'signIn.signedIn': 'Você já entrou neste aparelho.',
  /** Signed in already, after opening an emailed link that was spent or expired (a second tap on it). */
  'signIn.signedIn.spentLink':
    'Esse link de entrada já tinha sido usado ou venceu. Tudo certo: você continua conectado neste aparelho.',
  'signIn.open': 'Abrir o app',
  'signIn.leave': 'Sair',
  /** Before the address of the account this browser is signed in to. */
  'signIn.as': 'Conectado como {email}.',
  'signIn.switch': 'Usar outra conta',

  'signIn.email.subject': 'Seu link de acesso',
  'signIn.email.intro': 'Para entrar, abra este link e toque em "Entrar":',
  'signIn.email.expiry': 'Ele vale por 10 minutos e funciona uma vez.',
  'signIn.email.ignore':
    'Se não foi você quem pediu, ignore esta mensagem: nada muda na sua conta.',

  'signIn.confirm.title': 'Confirmar entrada',
  'signIn.confirm.body': 'Toque em Entrar para concluir. O link funciona uma vez.',
  'signIn.confirm.action': 'Entrar',
  'signIn.confirm.missing': 'Este endereço não traz um link de acesso completo.',
  'signIn.confirm.again': 'Entrar de novo',

  'signIn.profile.title': 'Como você se chama?',
  'signIn.profile.body': 'É o nome que o seu grupo vai ver. Dá para mudar depois.',
  'signIn.profile.firstName': 'Nome',
  'signIn.profile.lastName': 'Sobrenome',
  'signIn.profile.missing': 'Diga pelo menos o seu nome.',
  'signIn.profile.birthDate': 'Data de nascimento',
  'signIn.profile.birthDate.help': 'Os grupos em que você está veem a sua idade.',
  'signIn.profile.birthDate.missing': 'Diga a sua data de nascimento.',
  'signIn.profile.birthDate.invalid': 'Confira a data: ela não parece certa.',

  'signIn.invite.title': 'Por enquanto, só com convite',
  'signIn.invite.body':
    'Sua conta foi criada, mas para entrar no app você precisa do link de vínculo que o organizador do seu grupo manda. Abra o link neste aparelho, com esta conta, e você entra no seu perfil.',
  'signIn.profile.save': 'Continuar',
  'signIn.profile.saving': 'Salvando...',
  'signIn.profile.added':
    'Se o organizador do seu grupo já te cadastrou, peça a ele o seu link de vínculo: assim você entra no perfil que já existe, com seus jogos.',

  'signIn.claim.title': 'Este é você?',
  'signIn.claim.body':
    'Este link foi feito para o perfil abaixo. Ao confirmar, sua conta passa a ser esse perfil, com os jogos e grupos dele.',
  'signIn.claim.action': 'Sim, sou eu',
  'signIn.claim.busy': 'Vinculando...',
  'signIn.claim.notMe': 'Não sou eu',
  'signIn.claim.signInFirst': 'Entre primeiro: depois você volta aqui para confirmar o perfil.',
  'signIn.claim.bad':
    'Este link de vínculo já foi usado, venceu ou não está completo. Peça outro ao organizador.',
  /** No secret reached the page: the address lost the end of the link (`#...`), or the wait to sign in ran out. */
  'signIn.claim.missing':
    'Este endereço não traz o fim do link de vínculo. Abra de novo o link que você recebeu, inteiro.',
  'signIn.claim.hasPlayer':
    'Esta conta já tem um perfil. Para usar este link, saia e entre com outra conta.',
  'signIn.claim.taken': 'Esse perfil já pertence a outra conta.',
  'signIn.claim.minor': 'Este perfil não pode ser vinculado a uma conta.',

  'signIn.sessions.title': 'Aparelhos conectados',
  'signIn.sessions.help':
    'Cada aparelho onde você entrou. Encerrar um faz ele sair na hora; para voltar, é preciso entrar de novo.',
  'signIn.sessions.unknown': 'Aparelho desconhecido',
  'signIn.sessions.device': '{browser} em {system}',
  'signIn.sessions.since': 'Desde {date}',
  'signIn.sessions.current': 'Este aparelho',
  'signIn.sessions.end': 'Encerrar',
  /** Read after "Encerrar" by a screen reader. */
  'signIn.sessions.endLabel': 'a sessão em {device}',
  'signIn.sessions.endOthers': 'Encerrar os outros',

  'signIn.claimLink.action': 'Link de vínculo',
  'signIn.claimLink.copied': 'Link copiado',
  'signIn.claimLink.busy': 'Gerando...',
  'signIn.claimLink.help':
    'Mande este link só para essa pessoa. Quem abrir e entrar passa a ser este perfil, com os jogos dele. Vale por 7 dias e funciona uma vez; um novo link cancela o anterior.',
} as const
