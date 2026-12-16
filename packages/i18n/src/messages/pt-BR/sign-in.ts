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
  /* A person's own data, one file (C29.5). */
  'signIn.ownData.title': 'Seus dados',
  'signIn.ownData.help':
    'Um arquivo com tudo o que o app guarda sobre você: sua conta, seu perfil e o que os grupos registram sobre você, como você vê no app. Não traz dados pessoais de outras pessoas.',
  'signIn.ownData.download': 'Baixar meus dados',
  'signIn.ownData.limited':
    'Você acabou de baixar seus dados. Espere um minuto para baixar de novo.',
  /* Erasure (C27.14): money and trust, the calm register. */
  'signIn.erasure.open': 'Apagar meus dados',
  'signIn.erasure.title': 'Apagar meus dados',
  'signIn.erasure.intro':
    'Você pode pedir para apagar sua conta e seus dados pessoais. Leia o que sai e o que fica antes de confirmar.',
  'signIn.erasure.leaves.title': 'O que sai',
  'signIn.erasure.leaves.body':
    'Sua conta e seus jeitos de entrar, seu perfil (nome, foto, nascimento, contato e código) e os assistentes que você conectou. Ninguém mais encontra você no app.',
  'signIn.erasure.stays.title': 'O que fica com cada grupo',
  'signIn.erasure.stays.body':
    'Os jogos e o caixa são dos grupos. Ficam com o nome que cada grupo usa para você, sem ligação com nenhuma conta, e os organizadores ainda podem falar com você fora do app sobre o que ficou em aberto.',
  'signIn.erasure.stays.none': 'Você não joga em nenhum grupo.',
  'signIn.erasure.stays.group': '{group} fica com você como {name}',
  'signIn.erasure.stays.owes': 'Seu saldo de {amount} continua devido a esse grupo',
  'signIn.erasure.stays.credit': 'Seu crédito de {amount} fica no caixa desse grupo',
  'signIn.erasure.media':
    'Fotos e vídeos em que você aparece ficam com o grupo; só as marcações com seu nome saem. Para tirar uma foto, peça ao organizador do grupo.',
  'signIn.erasure.when.title': 'Quando',
  'signIn.erasure.when.body':
    'Ao confirmar, você sai de todos os aparelhos e os grupos deixam de ver sua conta. A partir de {date}, seus dados são apagados. Se você entrar de novo antes disso, o pedido é cancelado e tudo fica como estava.',
  'signIn.erasure.copies':
    'Depois disso não dá para desfazer. As cópias de segurança que guardamos se apagam sozinhas em até 30 dias. Aparelhos de outras pessoas deixam de mostrar seus dados quando se conectarem de novo.',
  'signIn.erasure.alone.title': 'Antes, passe a organização',
  'signIn.erasure.alone.body':
    'Você é o único organizador destes grupos. Passe a organização para outra pessoa ou apague o grupo; depois volte aqui.',
  'signIn.erasure.alone.open': 'Abrir {group}',
  'signIn.erasure.fresh.body':
    'Para confirmar que é você, entre de novo. Depois você volta para esta página.',
  'signIn.erasure.fresh.sent':
    'Enviamos um link para {email}. Abra-o neste aparelho para voltar aqui.',
  'signIn.erasure.fresh.again': 'Entrar de novo',
  'signIn.erasure.stale':
    'Faz mais de 10 minutos que você entrou. Entre de novo para confirmar que é você.',
  'signIn.erasure.confirm': 'Apagar meus dados',
  'signIn.erasure.busy': 'Enviando...',
  'signIn.erasure.keep': 'Voltar para o app',
  'signIn.erasure.ask.title': 'Apagar seus dados?',
  'signIn.erasure.ask.body':
    'Você sai de todos os aparelhos agora. A partir de {date}, não dá para desfazer.',
  'signIn.erasure.ask.yes': 'Sim, apagar',
  'signIn.erasure.ask.no': 'Cancelar',
  'signIn.erasure.done.title': 'Pedido recebido',
  'signIn.erasure.done.body':
    'Você saiu de todos os aparelhos. A partir de {date}, seus dados são apagados. Se mudar de ideia, entre de novo antes disso e o pedido é cancelado.',
  'signIn.erasure.cancelled.title': 'Pedido cancelado',
  'signIn.erasure.cancelled.body':
    'Você entrou de novo, então seu pedido para apagar os dados foi cancelado. Sua conta e seus grupos estão como antes. Assistentes que você tinha conectado precisam ser conectados de novo.',
  'signIn.erasure.cancelled.open': 'Abrir o app',
  'signIn.erasure.done.home': 'Ir para o início',
  'signIn.erasure.byContact':
    'Por enquanto, peça para apagar seus dados pelo contato que está na política de privacidade.',
  'signIn.erasure.byContact.open': 'Abrir a política de privacidade',
  'signIn.erasure.signedOut': 'Entre para pedir que seus dados sejam apagados.',
} as const
