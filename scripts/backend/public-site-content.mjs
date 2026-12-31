// Shared structure, translated independently. Keep button names aligned with locales/*.json.
const appleRefund = 'https://support.apple.com/118223';
const googleRefund = 'https://support.google.com/googleplay/answer/2479637';
export const siteContent = {
  en: {
    skip: 'Skip to content', mainNav: 'Main navigation', footerNav: 'Footer navigation', language: 'Website language',
    nav: ['Privacy', 'Support', 'Delete account'],
    titles: ['Learn maths with your kitten', 'Privacy policy', 'Game support', 'Delete your account'],
    intros: [
      'Practise maths with a virtual kitten. Explore times tables, fractions and everyday puzzles in Latvian, English or Russian.',
      'Find out what Math Mews saves, who handles purchases and how to manage your data.',
      'Need to find a saved game or check a coin purchase? Start here or email us.',
      'Deleting your Math Mews account removes all its pets, progress and remaining coins. You cannot undo this.',
    ],
    catAlt: 'The orange and white Math Mews kitten',
    publisherLabel: 'Publisher', emailLabel: 'Support', publisherPlaceholder: 'Publisher pending', emailPlaceholder: 'Contact pending',
    hosted: 'Hosted on GitHub Pages.', githubPrivacy: 'GitHub privacy statement',
    cardTitles: ['Privacy policy', 'Support', 'Account deletion'],
    cardDescriptions: ['See what the game saves and why.', 'Find a saved game or check a purchase.', 'Request deletion if you no longer have your device.'],
    subjects: ['Math Mews support', 'Math Mews account deletion request'],
    question: 'Which number is missing?', reveal: 'Show the answer', solution: '7. Six groups of seven make 42.',
    support: [
      { title: 'Contact support', contact: true, emailButton: 'Email support', paragraphs: [
        'A parent or guardian can write on behalf of a child. Tell us your device model, game version and what happened. Leave out passwords, sign-in codes, card details and the child’s real name.',
      ] },
      { title: 'Keep your kitten when changing phones', paragraphs: [
        'On the old iPhone, open Settings and find Account recovery. Choose Protect this account and follow the Apple sign-in steps before removing the game.',
        'On the new device, choose Continue with Apple and use the same Apple Account. If you already started another game, choose Restore another account in Settings. Select your saved game. Accounts and coin balances stay separate.',
        'If your guest game is still on the old phone, keep it installed. Without a linked account we may be unable to find it after you remove the app.',
      ] },
      { title: 'Coin packs', paragraphs: [
        'You can earn coins by solving puzzles. The optional packs contain 100, 500 or 1,200 coins. Tap the coin counter to see the purchase options. On iOS a grown-up must complete the parent check and link an Apple Account. Signing in does not start a purchase.',
        'The store shows the price before confirmation. Coins are shared by all pets on the account. Purchased coins do not expire and cannot be transferred or exchanged for cash.',
      ] },
      { title: 'Missing coins', paragraphs: [
        'If you have a receipt, do not buy the same pack again. Check the game account, reconnect to the internet and reopen the game. A balance check does not return coins already spent.',
        'If coins are still missing, email the date, pack size and store order number. Keep the receipt and cover any unrelated personal details.',
      ] },
      { title: 'Refunds and account deletion', paragraphs: [
        'The store decides refund requests. A refund deducts those coins and can leave a negative balance if they were spent. Account deletion does not issue a refund.',
      ], links: [[appleRefund, 'Request a refund from Apple'], [googleRefund, 'Google Play refunds'], ['delete-account.html', 'Delete your account']] },
    ],
    deletion: [
      { title: 'Delete in the app', id: 'app', paragraphs: [
        'Open Settings and select Delete account and data. Ask a grown-up to complete the check and confirm. If you linked Apple, sign in again when asked so the game can revoke its access.',
        'Keep the game installed until you see the starting screen again. If a request is pending, keep the request ID, reconnect and retry. Contact support if it stays pending.',
      ] },
      { title: 'Request deletion without the app', id: 'request', contact: true, emailButton: 'Request deletion by email', deletionEmail: true, paragraphs: [
        'A parent or guardian can also write for a child. Identify the game using the linked email or game account ID if known. Never include a password, sign-in code or payment card details.',
        'The button opens your mail app. Send the message there. We need to verify ownership before deletion. An account ID alone is insufficient. We may be unable to verify an unlinked guest account after the original device is lost.',
      ] },
      { title: 'What is removed and retained', paragraphs: [
        'This removes the account, all cloud saves and the RevenueCat customer profile. It closes the test and live wallets. Deleting the app alone leaves cloud records in place.',
        'We retain limited transaction and wallet records under an account ID to check refunds and prevent duplicate credits. A deletion record lets us check the result of your request. The store manages your purchase history and refunds separately.',
      ], links: [['privacy.html#retention','Data retention'], ['support.html','Contact support']] },
    ],
  },
  lv: {
    skip: 'Pāriet uz saturu', mainNav: 'Galvenā navigācija', footerNav: 'Lapas saites', language: 'Vietnes valoda',
    nav: ['Privātums', 'Atbalsts', 'Dzēst kontu'],
    titles: ['Mācies matemātiku kopā ar kaķēnu', 'Privātuma politika', 'Palīdzība spēlē', 'Konta dzēšana'],
    intros: [
      'Math Mews ir matemātikas spēle latviešu valodā. Apgūsti reizrēķinu, risini uzdevumus ar daļām un iekārto kaķēnam mājas.',
      'Uzzini, ko Math Mews saglabā, kas apstrādā pirkumus un kā vari pārvaldīt savus datus.',
      'Nevari atrast saglabāto spēli vai pēc pirkuma trūkst monētu? Izmēģini tālāk aprakstītās darbības vai raksti mums.',
      'Dzēšot Math Mews kontu, neatgriezeniski zaudēsi visus šī konta kaķus, spēles progresu un atlikušās monētas.',
    ],
    catAlt: 'Math Mews rudais kaķēns ar baltu purniņu',
    publisherLabel: 'Izdevējs', emailLabel: 'Atbalsts', publisherPlaceholder: 'Izdevējs vēl nav norādīts', emailPlaceholder: 'Adrese vēl nav norādīta',
    hosted: 'Vietni uztur GitHub Pages.', githubPrivacy: 'GitHub privātuma paziņojums',
    cardTitles: ['Privātuma politika', 'Atbalsts', 'Konta dzēšana'],
    cardDescriptions: ['Uzzini, kādus datus spēle glabā un kāpēc.', 'Atrodi saglabāto spēli vai pārbaudi pirkumu.', 'Uzzini, kā dzēst kontu arī tad, ja ierīce vairs nav pieejama.'],
    subjects: ['Math Mews atbalsts', 'Math Mews konta dzēšanas pieprasījums'],
    question: 'Kurš skaitlis trūkst?', reveal: 'Parādīt atbildi', solution: '7. Sešās grupās pa septiņi kopā ir 42.',
    support: [
      { title: 'Sazinies ar atbalstu', contact: true, emailButton: 'Rakstīt atbalstam', paragraphs: [
        'Bērna vārdā var rakstīt vecāks vai aizbildnis. Norādi ierīces modeli un spēles versiju. Īsi apraksti, kas notika. Nesūti paroles, pierakstīšanās kodus, maksājumu kartes datus vai bērna īsto vārdu.',
      ] },
      { title: 'Kā pārcelt spēli uz citu telefonu', paragraphs: [
        'Vecajā iPhone atver spēles iestatījumus. Sadaļā “Konta atjaunošana” izvēlies “Aizsargāt šo kontu” un piesaisti Apple kontu. Izdari to, pirms noņem spēli no telefona.',
        'Jaunajā ierīcē izvēlies “Turpināt ar Apple” un izmanto to pašu Apple kontu. Ja jau sāki citu spēli, iestatījumos izvēlies “Atjaunot citu kontu”. Tad izvēlies saglabāto spēli. Katram kontam saglabājas sava spēle un monētu atlikums.',
        'Ja spēlē kā viesis un konts vēl nav piesaistīts, atstāj spēli vecajā telefonā. Pēc lietotnes noņemšanas viesa spēli var nebūt iespējams atgūt.',
      ] },
      { title: 'Monētu pakas', paragraphs: [
        'Monētas var nopelnīt, risinot uzdevumus. Ja vēlies iegādāties 100, 500 vai 1200 monētas, pieskaries monētu skaitītājam. iOS ierīcē pieaugušajam jāizpilda vecāku pārbaude un jāpiesaista Apple konts. Pierakstīšanās pati par sevi pirkumu nesāk.',
        'Cena redzama pirms pirkuma apstiprināšanas. Visiem viena konta kaķiem ir kopīgs monētu atlikums. Iegādātajām monētām nav derīguma termiņa. Tās nevar pārcelt uz citu kontu vai apmainīt pret naudu.',
      ] },
      { title: 'Trūkstošas monētas', paragraphs: [
        'Ja ir pirkuma čeks, nepērc to pašu paku vēlreiz. Pārbaudi, vai atvērts pareizais spēles konts. Pieslēdzies internetam un atver spēli vēlreiz. Pārbaudot atlikumu, iztērētās monētas atkārtoti nepiešķir.',
        'Ja monētu joprojām trūkst, atsūti pirkuma datumu, pakas lielumu un veikala pasūtījuma numuru. Saglabā čeku. Ja to pievieno vēstulei, aizklāj ar pirkumu nesaistītos personas datus.',
      ] },
      { title: 'Atmaksas un konta dzēšana', paragraphs: [
        'Par naudas atmaksu lemj lietotņu veikals. Pēc atmaksas spēle atskaita attiecīgās monētas. Ja tās jau iztērētas, atlikums var kļūt negatīvs. Konta dzēšana automātiski neatmaksā naudu.',
      ], links: [[appleRefund, 'Pieprasīt atmaksu no Apple'], [googleRefund, 'Atmaksa Google Play veikalā'], ['delete-account.html', 'Dzēst kontu']] },
    ],
    deletion: [
      { title: 'Dzēs kontu lietotnē', id: 'app', paragraphs: [
        'Atver iestatījumus un izvēlies “Dzēst kontu un datus”. Palūdz pieaugušajam izpildīt pārbaudi un apstiprināt dzēšanu. Ja piesaistīts Apple konts, pēc pieprasījuma pieraksties vēlreiz, lai spēle varētu atsaukt piekļuvi.',
        'Atstāj spēli ierīcē, līdz atkal parādās sākuma ekrāns. Ja dzēšana vēl nav pabeigta, saglabā pieprasījuma numuru, pieslēdzies internetam un mēģini vēlreiz. Ja statuss nemainās, raksti atbalstam.',
      ] },
      { title: 'Pieprasi dzēšanu bez lietotnes', id: 'request', contact: true, emailButton: 'Pieprasīt dzēšanu e-pastā', deletionEmail: true, paragraphs: [
        'Bērna vārdā var rakstīt vecāks vai aizbildnis. Ja zini, norādi piesaistīto e-pasta adresi vai spēles konta ID. Nesūti paroli, pierakstīšanās kodus vai maksājumu kartes datus.',
        'Poga atver e-pasta lietotni. Nosūti vēstuli tajā. Pirms dzēšanas mums jāpārliecinās, ka konts pieder tev. Ar konta ID vien nepietiek. Ja esi zaudējis ierīci un spēlēji kā viesis, var nebūt iespējams pārbaudīt konta piederību.',
      ] },
      { title: 'Kas tiek dzēsts un saglabāts', paragraphs: [
        'Dzēšam kontu, visas mākonī saglabātās spēles un RevenueCat klienta profilu. Slēdzam gan testa, gan īstās spēles monētu maku. Noņemot tikai lietotni, dati mākonī paliek.',
        'Lai pārbaudītu atmaksas un novērstu atkārtotu monētu piešķiršanu, saglabājam daļu darījumu un maka ierakstu ar konta ID. Dzēšanas ieraksts ļauj pārbaudīt pieprasījuma izpildi. Pirkumu vēsturi un atmaksas atsevišķi pārvalda lietotņu veikals.',
      ], links: [['privacy.html#retention','Datu glabāšana'],['support.html','Sazināties ar atbalstu']] },
    ],
  },
  ru: {
    skip: 'К содержанию', mainNav: 'Главное меню', footerNav: 'Ссылки внизу страницы', language: 'Язык сайта',
    nav: ['Приватность', 'Помощь', 'Удалить аккаунт'],
    titles: ['Учи математику вместе с котёнком', 'Политика конфиденциальности', 'Помощь в игре', 'Удаление аккаунта'],
    intros: [
      'Math Mews — игра с математическими задачами на русском, латышском и английском языках. Учи таблицу умножения и обустраивай дом для котёнка.',
      'Какие данные сохраняет Math Mews, кто обрабатывает покупки и как управлять своими данными.',
      'Не удаётся найти сохранённую игру или после покупки не пришли монеты? Попробуйте эти шаги или напишите нам.',
      'При удалении аккаунта Math Mews вы навсегда потеряете всех его питомцев, игровой прогресс и оставшиеся монеты.',
    ],
    catAlt: 'Рыжий котёнок Math Mews с белой мордочкой',
    publisherLabel: 'Издатель', emailLabel: 'Поддержка', publisherPlaceholder: 'Издатель пока не указан', emailPlaceholder: 'Адрес пока не указан',
    hosted: 'Сайт размещён на GitHub Pages.', githubPrivacy: 'Конфиденциальность на GitHub',
    cardTitles: ['Конфиденциальность', 'Помощь', 'Удаление аккаунта'],
    cardDescriptions: ['Какие данные хранит игра и зачем.', 'Найдите сохранённую игру или проверьте покупку.', 'Как запросить удаление, если у вас больше нет устройства.'],
    subjects: ['Поддержка Math Mews', 'Запрос на удаление аккаунта Math Mews'],
    question: 'Какого числа не хватает?', reveal: 'Показать ответ', solution: '7. Шесть групп по семь дают 42.',
    support: [
      {title:'Связаться с поддержкой', contact:true, emailButton:'Написать в поддержку', paragraphs:[
        'За ребёнка может написать родитель или опекун. Укажите модель устройства, версию игры и кратко опишите проблему. Не присылайте пароли, коды входа, данные карты или настоящее имя ребёнка.',
      ]},
      {title:'Как перенести игру на другой телефон', paragraphs:[
        'На старом iPhone откройте настройки игры. В разделе «Восстановление аккаунта» нажмите «Защитите этот аккаунт» и привяжите Аккаунт Apple до удаления приложения.',
        'На новом устройстве выберите вход с Apple и используйте тот же аккаунт. Если вы уже начали другую игру, в настройках нажмите «Восстановить другой аккаунт». Выберите сохранённую игру. У каждого аккаунта останутся свои игры и монеты.',
        'Если вы играли как гость и ещё не привязали аккаунт, оставьте игру на старом телефоне. После удаления приложения восстановить гостевую игру может быть невозможно.',
      ]},
      {title:'Наборы монет', paragraphs:[
        'Монеты можно заработать, решая задачи. Чтобы купить 100, 500 или 1 200 монет, нажмите на счётчик монет. На iOS взрослый должен пройти родительскую проверку и привязать Аккаунт Apple. При входе в аккаунт деньги не списываются.',
        'Цена видна до подтверждения покупки. У всех питомцев одного аккаунта общий баланс. Купленные монеты не сгорают. Их нельзя обменять на деньги или передать другому аккаунту.',
      ]},
      {title:'Монеты не пришли', paragraphs:[
        'Если у вас есть чек, не покупайте набор повторно. Проверьте аккаунт, подключитесь к интернету и снова откройте игру. Проверка баланса не возвращает потраченные монеты.',
        'Если баланс не обновился, пришлите дату покупки, размер набора и номер заказа в магазине. Сохраните чек. Если приложите его к письму, скройте лишние персональные данные.',
      ]},
      {title:'Возвраты и удаление аккаунта', paragraphs:[
        'Решение о возврате принимает магазин приложений. После возврата монеты списываются. Если вы их уже потратили, баланс может стать отрицательным. Удаление аккаунта не влечёт за собой возврат денег.',
      ], links:[[appleRefund,'Запросить возврат у Apple'], [googleRefund,'Возврат в Google Play'], ['delete-account.html','Удалить аккаунт']]},
    ],
    deletion: [
      {title:'Удаление в приложении', id:'app', paragraphs:[
        'В настройках выберите «Удалить аккаунт и данные». Попросите взрослого пройти проверку и подтвердить удаление. Если вы привязали Аккаунт Apple, при появлении запроса войдите ещё раз, чтобы игра могла отозвать доступ.',
        'Не удаляйте приложение до возвращения на начальный экран. Если запрос ещё обрабатывается, сохраните его номер, подключитесь к интернету и повторите попытку. Если статус не меняется, напишите в поддержку.',
      ]},
      {title:'Запрос без приложения',id:'request',contact:true,emailButton:'Запросить удаление по почте',deletionEmail:true,paragraphs:[
        'За ребёнка может написать родитель или опекун. Укажите привязанный адрес электронной почты или идентификатор игрового аккаунта, если он известен. Не присылайте пароль, коды входа и данные карты.',
        'Кнопка откроет почтовое приложение. Отправьте письмо в нём. Перед удалением мы проверим, принадлежит ли вам аккаунт. Одного идентификатора недостаточно. Если вы потеряли устройство и играли как гость, подтвердить владение аккаунтом может быть невозможно.',
      ]},
      {title:'Что удаляется и что остаётся',paragraphs:[
        'Мы удаляем аккаунт, все облачные сохранения и профиль клиента RevenueCat. Оба кошелька, тестовый и основной, закрываются. Если удалить только приложение, данные останутся в облаке.',
        'Часть записей о транзакциях и движении монет сохраняется с идентификатором аккаунта для проверки возвратов и защиты от повторного начисления. Запись об удалении позволяет проверить статус запроса. Историей покупок и возвратами отдельно управляет магазин приложений.',
      ],links:[['privacy.html#retention','Хранение данных'],['support.html','Связаться с поддержкой']]},
    ],
  },
};
