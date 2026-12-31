import type { AppLocale } from "@/types/locale";
import { PRIVACY_POLICY_LAST_UPDATED, SUPPORT_EMAIL, PUBLISHER_NAME } from "@/constants/legal";

export type PrivacySection = { title: string; paragraphs: string[]; id?: string };
export type PrivacyPolicyContent = {
  screenTitle: string;
  screenHint: string;
  lastUpdatedLabel: string;
  viewOnline: string;
  contactLabel: string;
  sections: PrivacySection[];
};

const EN: PrivacyPolicyContent = {
  screenTitle: "Privacy policy",
  screenHint: "Your game, purchases and choices.",
  lastUpdatedLabel: "Last updated " + PRIVACY_POLICY_LAST_UPDATED,
  viewOnline: "View online",
  contactLabel: "Questions?",
  sections: [
    { title: "Who looks after your data?", paragraphs: [
      PUBLISHER_NAME + " publishes Math Mews and is responsible for how the game uses personal data. For privacy requests, write to " + SUPPORT_EMAIL + ".",
      "A grown-up can help you use these settings. Give your kitten a nickname. Leave your real name, school and address out of the game.",
    ] },
    { title: "Guest play and sign-in", paragraphs: [
      "When you first connect, Math Mews creates a guest account with a unique ID. You can play without entering an email address. A guest ID still lets our services recognise the same game.",
      "A grown-up can use Sign in with Apple to protect a game or recover it on another device. Supabase processes the sign-in ID and any email address Apple shares, including a relay address if you choose to hide your email. The app stores session credentials on the device so you can stay signed in.",
    ] },
    { title: "Your saves", paragraphs: [
      "Your device stores the language, settings, pet names, room layouts, puzzle results and unlocked items. Supabase hosts your account, cloud saves and wallet. The account ID connects your pets, rewards, spending and balance adjustments.",
      "You can practise offline after setup. Rewards sync when you reconnect. Keep an unlinked guest game installed. A purchase receipt alone cannot recover a lost game.",
      "The app keeps up to 30 recent error reports on this device for troubleshooting. It does not send these reports automatically.",
    ] },
    { title: "Payments and service providers", paragraphs: [
      "The app store processes payments. We do not receive your card details. RevenueCat receives the game account ID to check purchases, even when you open the game as a guest. It processes purchase history, product and transaction IDs, device and app information, and may infer the country from the IP address.",
      "We use this information to deliver coins to the right account, check balances, prevent duplicate credits and handle refunds. RevenueCat also uses purchase data to show the publisher sales reports. We do not sell personal data or use advertising trackers.",
      "Our services communicate over HTTPS. Service providers may process connection and security logs, including IP addresses. GitHub Pages hosts the public website and logs visitors’ IP addresses for security. The language switch on the site uses no cookies.",
    ] },
    { title: "Children and purchases", paragraphs: [
      "Parents or guardians should handle sign-in, purchases, support and deletion. The parent check asks a grown-up to enter a sequence of digits. It cannot verify age or provide parental consent.",
      "Coin packs are optional. A grown-up must link an Apple Account before buying on iOS. Purchased coins do not expire. All pets on the account share one balance.",
      "If a child has shared personal details by mistake, write to us so we can investigate and remove them where appropriate.",
    ] },
    { title: "Support and your choices", paragraphs: [
      "We use your email address and the details you send to answer questions and verify account ownership. Please leave out passwords, sign-in codes and card details.",
      "You can ask for access, correction, erasure or a copy of your data. Depending on the circumstances, you can object to processing or request restriction or portability. You can also contact the Latvian Data State Inspectorate at dvi.gov.lv or your local data protection authority.",
    ] },
    { title: "Deleting your account", paragraphs: [
      "In Settings, choose Delete account and data. A grown-up must confirm. Deletion covers all pets and balances in both the test and live versions. We revoke the game’s Apple access if linked, remove its RevenueCat customer profile and delete the cloud saves and sign-in account. Store refunds are separate.",
      "If deletion is pending, keep the app installed and retry with an internet connection. If you cannot open the app, email support. We need to verify ownership before acting on an email request.",
    ] },
    { id: "retention", title: "How long data stays", paragraphs: [
      "Active cloud saves and the account remain until deletion completes. Removing the app does not close the account. While deletion is pending, a status record and the session allow you to retry.",
      "Limited wallet, transaction and deletion records linked to an account ID remain after deletion for refund checks, duplicate prevention and confirmation of deletion. The game has no automatic expiry for these records. Service providers may keep separate backups and operational logs under their own schedules.",
    ] },
  ],
};

const LV: PrivacyPolicyContent = {
  screenTitle: "Privātuma politika",
  screenHint: "Tava spēle, pirkumi un iespējas pārvaldīt datus.",
  lastUpdatedLabel: "Atjaunināts " + PRIVACY_POLICY_LAST_UPDATED,
  viewOnline: "Skatīt internetā",
  contactLabel: "Jautājumi?",
  sections: [
    { title: "Kas atbild par taviem datiem?", paragraphs: [
      "Math Mews izdevējs un personas datu pārzinis ir " + PUBLISHER_NAME + ". Par datu apstrādi vari rakstīt uz " + SUPPORT_EMAIL + ".",
      "Palūdz pieaugušajam palīdzēt ar iestatījumiem. Kaķēnam izvēlies izdomātu vārdu. Spēlē neraksti savu īsto vārdu, skolas nosaukumu vai adresi.",
    ] },
    { title: "Viesa konts un pierakstīšanās", paragraphs: [
      "Pirmo reizi pieslēdzoties internetam, spēle izveido viesa kontu ar unikālu identifikatoru jeb ID. Tu vari spēlēt bez e-pasta adreses. Arī viesa konta ID ļauj mūsu pakalpojumiem atpazīt to pašu spēli.",
      "Pieaugušais var pierakstīties ar Apple, lai aizsargātu spēli vai atjaunotu to citā ierīcē. Supabase apstrādā pierakstīšanās identifikatoru un Apple nodoto e-pasta adresi, ja tāda ir. Ja izvēlies slēpt savu adresi, Apple var nodot pārsūtīšanas adresi. Lai nebūtu jāpierakstās katru reizi, lietotne ierīcē glabā sesijas datus.",
    ] },
    { title: "Saglabātās spēles", paragraphs: [
      "Ierīcē glabājas valodas izvēle, iestatījumi, kaķu vārdi, istabu iekārtojums, uzdevumu rezultāti un atbloķētie priekšmeti. Supabase glabā kontu, spēles datus mākonī un monētu maku. Konta ID sasaista kaķus, nopelnītās un iztērētās monētas un atlikuma korekcijas.",
      "Pēc pirmās iestatīšanas uzdevumus vari risināt arī bez interneta. Kad atkal esi tiešsaistē, spēle sinhronizē balvas. Ja spēlē kā viesis un konts vēl nav piesaistīts, atstāj spēli ierīcē. Ar pirkuma čeku vien spēli atgūt nevar.",
      "Lai palīdzētu atrast kļūdas, lietotne šajā ierīcē glabā līdz 30 jaunākajiem kļūdu ziņojumiem. Tā tos automātiski nenosūta.",
    ] },
    { title: "Maksājumi un pakalpojumu sniedzēji", paragraphs: [
      "Maksājumus apstrādā lietotņu veikals. Mēs nesaņemam tavas maksājumu kartes datus. Lai pārbaudītu pirkumus, RevenueCat saņem spēles konta ID arī tad, kad atver spēli kā viesis. RevenueCat apstrādā pirkumu vēsturi, produktu un darījumu identifikatorus, informāciju par ierīci un lietotni un var noteikt valsti pēc IP adreses.",
      "Šos datus izmantojam, lai ieskaitītu monētas pareizajā kontā, pārbaudītu atlikumu, novērstu dubultu ieskaitīšanu un apstrādātu atmaksas. RevenueCat izmanto pirkumu datus arī pārdošanas pārskatiem, ko redz izdevējs. Mēs nepārdodam personas datus un neizmantojam reklāmas izsekošanas rīkus.",
      "Datus pārraidām šifrēti, izmantojot HTTPS. Pakalpojumu sniedzēji savienojumu un drošības žurnālos var reģistrēt IP adreses. Publisko vietni uztur GitHub Pages, kas drošības nolūkos reģistrē apmeklētāju IP adreses. Valodas pārslēgšanai vietnē sīkdatnes neizmantojam.",
    ] },
    { title: "Bērni un pirkumi", paragraphs: [
      "Pierakstīšanos, pirkumus, saziņu ar atbalstu un konta dzēšanu uztici vecākam vai aizbildnim. Vecāku pārbaudē pieaugušajam jāievada ciparu virkne. Tā neapstiprina vecumu un neaizstāj vecāku piekrišanu.",
      "Monētu pirkumi ir brīvprātīgi. Pirms pirkuma iOS ierīcē pieaugušajam jāpiesaista Apple konts. Iegādātajām monētām nav derīguma termiņa. Visiem viena konta kaķiem ir kopīgs monētu atlikums.",
      "Ja bērns nejauši izpaudis personas datus, lūdzam mums uzrakstīt, lai varam pārbaudīt notikušo un vajadzības gadījumā datus dzēst.",
    ] },
    { title: "Atbalsts un tavas tiesības", paragraphs: [
      "E-pasta adresi un vēstulē sniegto informāciju izmantojam, lai atbildētu un pārbaudītu konta piederību. Nesūti paroles, pierakstīšanās kodus vai maksājumu kartes datus.",
      "Vari lūgt piekļuvi saviem datiem, to kopiju, labošanu vai dzēšanu. Atkarībā no apstākļiem vari iebilst pret apstrādi, pieprasīt tās ierobežošanu vai datu pārnešanu. Vari iesniegt sūdzību Datu valsts inspekcijā vietnē dvi.gov.lv vai savas valsts datu aizsardzības iestādē.",
    ] },
    { title: "Konta dzēšana", paragraphs: [
      "Iestatījumos izvēlies “Dzēst kontu un datus”. Dzēšanu apstiprina pieaugušais. Tā aptver visus kaķus un monētu atlikumus gan testa, gan publiskajā versijā. Ja piesaistīts Apple konts, atsaucam spēles piekļuvi tam. Dzēšam RevenueCat klienta profilu, mākonī saglabātās spēles un pierakstīšanās kontu. Atmaksa jāpieprasa atsevišķi veikalā.",
      "Ja dzēšana vēl turpinās, atstāj lietotni ierīcē un mēģini vēlreiz, kad ir internets. Ja nevari atvērt spēli, raksti atbalstam. Pirms e-pastā pieprasītas dzēšanas mums jāpārbauda konta piederība.",
    ] },
    { id: "retention", title: "Datu glabāšana", paragraphs: [
      "Kontu un aktīvos spēles datus mākonī glabājam līdz konta dzēšanas pabeigšanai. Lietotnes noņemšana kontu neslēdz. Kamēr dzēšana turpinās, statusa ieraksts un sesija ļauj mēģināt vēlreiz.",
      "Pēc dzēšanas saglabājas daļa ar konta ID saistīto maka, darījumu un dzēšanas ierakstu. Tie vajadzīgi atmaksu pārbaudei, dubultas monētu piešķiršanas novēršanai un dzēšanas apstiprināšanai. Šiem ierakstiem pašlaik nav automātiska dzēšanas termiņa. Pakalpojumu sniedzēji rezerves kopijas un darbības žurnālus var glabāt atsevišķi saskaņā ar saviem termiņiem.",
    ] },
  ],
};

const RU: PrivacyPolicyContent = {
  screenTitle: "Политика конфиденциальности",
  screenHint: "Ваши данные, покупки и настройки.",
  lastUpdatedLabel: "Обновлено " + PRIVACY_POLICY_LAST_UPDATED,
  viewOnline: "Открыть на сайте",
  contactLabel: "Есть вопросы?",
  sections: [
    { title: "Кто отвечает за данные?", paragraphs: [
      "Издатель Math Mews и лицо, ответственное за обработку персональных данных, — " + PUBLISHER_NAME + ". Вопросы о данных можно отправить на " + SUPPORT_EMAIL + ".",
      "Попроси взрослого помочь с настройками. Придумай котёнку кличку. Не указывай в игре своё настоящее имя, школу или адрес.",
    ] },
    { title: "Гостевой аккаунт и вход", paragraphs: [
      "При первом подключении игра создаёт гостевой аккаунт с уникальным идентификатором. Можно играть без электронной почты. По этому идентификатору наши сервисы узнают игру и при следующем запуске.",
      "Взрослый может войти с Apple, чтобы защитить игру или восстановить её на другом устройстве. Supabase обрабатывает идентификатор входа и адрес электронной почты, если Apple его передаёт. Если вы скрыли адрес, Apple может передать адрес для пересылки. Данные сеанса хранятся на устройстве, чтобы не приходилось входить каждый раз.",
    ] },
    { title: "Сохранённые игры", paragraphs: [
      "На устройстве хранятся язык, настройки, клички питомцев, обстановка комнат, результаты заданий и открытые предметы. Supabase хранит аккаунт, облачные сохранения и кошелёк. По идентификатору аккаунта мы связываем питомцев, награды, расходы и корректировки баланса.",
      "После настройки можно решать задачи без интернета. Награды синхронизируются при подключении. Если гостевой аккаунт ещё не привязан, сохраните приложение на устройстве. Одного чека недостаточно, чтобы восстановить игру.",
      "Для поиска неполадок приложение хранит на устройстве до 30 последних отчётов об ошибках. Оно не отправляет их автоматически.",
    ] },
    { title: "Платежи и поставщики услуг", paragraphs: [
      "Оплату обрабатывает магазин приложений. Мы не получаем данные банковской карты. Для проверки покупок RevenueCat получает идентификатор игрового аккаунта даже при запуске игры в гостевом режиме. Сервис обрабатывает историю покупок, идентификаторы товаров и транзакций, сведения об устройстве и приложении и может определить страну по IP-адресу.",
      "Эти данные нужны, чтобы зачислять монеты на нужный аккаунт, проверять баланс, предотвращать повторные начисления и обрабатывать возвраты. RevenueCat также использует данные о покупках для отчётов о продажах, которые видит издатель. Мы не продаём персональные данные и не используем рекламные трекеры.",
      "Данные передаются по HTTPS. Поставщики услуг могут записывать IP-адреса в журналы подключений и безопасности. Сайт размещён на GitHub Pages. В целях безопасности GitHub регистрирует IP-адреса посетителей. Для переключения языка на сайте файлы cookie не нужны.",
    ] },
    { title: "Дети и покупки", paragraphs: [
      "Вход в аккаунт, покупки, связь с поддержкой и удаление аккаунта следует поручить родителю или опекуну. При родительской проверке взрослому нужно ввести последовательность цифр. Такая проверка не подтверждает возраст и не заменяет согласие родителей.",
      "Покупать монеты необязательно. На iOS перед покупкой взрослому нужно привязать Аккаунт Apple. У всех питомцев одного аккаунта общий баланс. Купленные монеты не сгорают.",
      "Если ребёнок по ошибке сообщил персональные данные, напишите нам. Мы проверим, что произошло, и при необходимости удалим эти сведения.",
    ] },
    { title: "Поддержка и ваши права", paragraphs: [
      "Мы используем адрес электронной почты и содержание письма, чтобы ответить вам и проверить принадлежность аккаунта. Не присылайте пароли, коды входа или данные банковской карты.",
      "Вы можете запросить доступ к данным, их копию, исправление или удаление. В зависимости от обстоятельств можно возразить против обработки, ограничить её или запросить перенос данных. Жалобу можно подать в Государственную инспекцию данных Латвии на сайте dvi.gov.lv или в надзорный орган вашей страны.",
    ] },
    { title: "Удаление аккаунта", paragraphs: [
      "В настройках выберите «Удалить аккаунт и данные». Действие должен подтвердить взрослый. Оно затрагивает всех питомцев и баланс в тестовой и основной версиях. Мы отзываем доступ игры к привязанному Аккаунту Apple, удаляем профиль клиента RevenueCat, облачные сохранения и учётную запись игры. Возврат средств оформляется отдельно через магазин.",
      "Если удаление ещё не завершено, оставьте игру на устройстве и повторите попытку при подключении к интернету. Если не получается открыть игру, напишите в поддержку. Для удаления по электронной почте нам нужно проверить, кому принадлежит аккаунт.",
    ] },
    { id: "retention", title: "Хранение данных", paragraphs: [
      "Аккаунт и активные облачные сохранения хранятся до завершения удаления. Удаление приложения не закрывает аккаунт. Пока запрос обрабатывается, сохранённый статус и сеанс позволяют повторить попытку.",
      "После удаления остаётся часть записей о кошельке, транзакциях и удалении с идентификатором аккаунта. Они нужны для проверки возвратов, защиты от повторного начисления и подтверждения удаления. Срок автоматического удаления этих записей пока не установлен. Поставщики услуг могут хранить резервные копии и журналы по собственному графику.",
    ] },
  ],
};

export function getPrivacyPolicyContent(locale: AppLocale): PrivacyPolicyContent {
  return { en: EN, lv: LV, ru: RU }[locale];
}
