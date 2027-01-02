// What Swappo Studio writes on WhatsApp, in the five languages of the site.
// Limits set by WhatsApp: message 1024 characters, button 20.
// {name} = the child's first name. Never in a template: those open the
// conversation, possibly with a wrong number.
export const LANGS = ['en', 'fr', 'ar', 'ur', 'ru'];

// Sent outside the 24-hour window: Meta approves each one beforehand.
// name → language → [text, button]. Changing a text = a new approval (and a new name).
export const TEMPLATES: Record<string, Record<string, [string, string]>> = {
  studio_order_paid: {
    en: ['Thank you, your Swappo Studio order is paid. We now need your consent and a few photos to start the film. It takes two minutes, right here.', 'Start'],
    fr: ["Merci, votre commande Swappo Studio est payée. Il nous faut maintenant votre accord et quelques photos pour commencer le film. Cela prend deux minutes, ici même.", 'Commencer'],
    ar: ['شكرًا لكم، وصلنا ثمن طلبكم من Swappo Studio. نحتاج الآن إلى موافقتكم وبعض الصور لنبدأ الفيلم. يستغرق ذلك دقيقتين هنا في المحادثة.', 'ابدأ'],
    ur: ['شکریہ، آپ کے Swappo Studio آرڈر کی ادائیگی ہو گئی ہے۔ فلم شروع کرنے کے لیے اب ہمیں آپ کی اجازت اور چند تصاویر چاہئیں۔ یہ یہیں دو منٹ میں ہو جائے گا۔', 'شروع کریں'],
    ru: ['Спасибо, ваш заказ Swappo Studio оплачен. Чтобы начать фильм, нам нужны ваше согласие и несколько фотографий. Это займёт две минуты, прямо здесь.', 'Начать'],
  },
  studio_character_ready: {
    en: ['The character for your Swappo Studio order is ready. The film starts once you approve it.', 'See the character'],
    fr: ['Le personnage de votre commande Swappo Studio est prêt. Le film commence dès que vous le validez.', 'Voir le personnage'],
    ar: ['شخصية طلبكم من Swappo Studio جاهزة. نبدأ الفيلم فور موافقتكم عليها.', 'مشاهدة الشخصية'],
    ur: ['آپ کے Swappo Studio آرڈر کا کردار تیار ہے۔ آپ کی منظوری ملتے ہی فلم شروع ہو جائے گی۔', 'کردار دیکھیں'],
    ru: ['Персонаж для вашего заказа Swappo Studio готов. Мы начнём фильм, как только вы его утвердите.', 'Смотреть'],
  },
  studio_film_ready: {
    en: ['Your Swappo Studio film is ready.', 'Get the film'],
    fr: ['Votre film Swappo Studio est prêt.', 'Recevoir le film'],
    ar: ['فيلمكم من Swappo Studio جاهز.', 'استلام الفيلم'],
    ur: ['آپ کی Swappo Studio فلم تیار ہے۔', 'فلم حاصل کریں'],
    ru: ['Ваш фильм Swappo Studio готов.', 'Получить фильм'],
  },
};

const T: Record<string, Record<string, string>> = {
  en: {
    consent: "Before the photos, we need your consent:\n\n\"I am this child's parent or legal guardian. I agree that Swappo (Hannibal General Trading L.L.C - S.P.C) uses the photos I send here only to create the character and the films of this order, with artificial intelligence tools that may process them outside the UAE. I can have the photos deleted at any time by writing DELETE here.\"",
    agree: 'I agree', name: 'Thank you. To sign, write your first and last name (the parent, not the child).',
    photos: 'Perfect. Now send 3 to 5 photos of {name}, alone in the picture, in good light:\n1. the face\n2. the profile\n3. standing, head to toe',
    more: 'Received: {n}. We need at least 3 photos, please send the others.', enough: 'Received: {n}. You can add more (5 at most) or finish here.', done: 'That is all',
    first: 'We cannot keep this photo yet: your consent comes first.',
    working: 'Thank you, we have everything. We are creating the character of {name} and will send it to you here.',
    character: 'Here is the character of {name}. Do you like it? The film starts once you approve.', yes: 'I love it', change: 'Change something',
    note: 'What should we change? Describe it in one message (hair, face, clothes…).', noted: 'Noted. We will send you the new version here.',
    film: 'Great, the character is approved. We are starting the film of {name} and will send it to you here.',
    ready: 'The film of {name} is ready. Enjoy it together!', watch: 'Watch the film',
    del: 'Delete all the photos of this order? If the character is not made yet, we will need new ones.', delyes: 'Delete', delno: 'Keep them', deleted: 'The photos are deleted.', kept: 'We keep the photos.',
    stop: 'Understood, we will not write here any more. Your order goes on by email.', type: 'We can only read text and photos here.',
    help: 'Thank you, your message is with our team. They will answer you here or by email.', page: 'The next steps of this order are on your private page: the link is in our email.',
  },
  fr: {
    consent: "Avant les photos, il nous faut votre accord :\n\n« Je suis le parent ou le tuteur légal de cet enfant. J'accepte que Swappo (Hannibal General Trading L.L.C - S.P.C) utilise les photos envoyées ici uniquement pour créer le personnage et les films de cette commande, avec des outils d'intelligence artificielle qui peuvent les traiter hors des Émirats. Je peux faire supprimer les photos à tout moment en écrivant SUPPRIMER ici. »",
    agree: "J'accepte", name: "Merci. Pour signer, écrivez votre prénom et votre nom (ceux du parent, pas de l'enfant).",
    photos: 'Parfait. Envoyez maintenant 3 à 5 photos de {name}, sans autre personne, bien éclairées :\n1. le visage\n2. le profil\n3. debout, de la tête aux pieds',
    more: 'Photos reçues : {n}. Il en faut au moins 3, envoyez-nous les autres.', enough: 'Photos reçues : {n}. Vous pouvez en ajouter (5 au plus) ou terminer ici.', done: "C'est tout",
    first: "Nous ne pouvons pas encore garder cette photo : il nous faut d'abord votre accord.",
    working: 'Merci, nous avons tout. Nous créons le personnage de {name} et nous vous l\'envoyons ici.',
    character: 'Voici le personnage de {name}. Il vous plaît ? Le film commence dès que vous le validez.', yes: 'Il est parfait', change: 'Changer un détail',
    note: "Que faut-il changer ? Décrivez-le en un seul message (cheveux, visage, vêtements…).", noted: "C'est noté. Nous vous enverrons la nouvelle version ici.",
    film: 'Super, le personnage est validé. Nous commençons le film de {name} et nous vous l\'enverrons ici.',
    ready: 'Le film de {name} est prêt. Bon visionnage en famille !', watch: 'Regarder le film',
    del: "Supprimer toutes les photos de cette commande ? Si le personnage n'est pas encore créé, il nous en faudra de nouvelles.", delyes: 'Supprimer', delno: 'Les garder', deleted: 'Les photos sont supprimées.', kept: 'Nous gardons les photos.',
    stop: 'Compris, nous ne vous écrirons plus ici. Votre commande continue par email.', type: 'Ici, nous pouvons seulement lire les textes et les photos.',
    help: 'Merci, votre message est transmis à notre équipe. Elle vous répondra ici ou par email.', page: 'La suite de cette commande est sur votre page privée : le lien est dans notre email.',
  },
  ar: {
    consent: 'قبل إرسال الصور، نحتاج إلى موافقتكم:\n\n«أنا والد هذا الطفل أو والدته أو الوصي القانوني عليه. أوافق على أن يستخدم Swappo (Hannibal General Trading L.L.C - S.P.C) الصور التي أرسلها هنا لابتكار الشخصية وأفلام هذا الطلب فقط، بأدوات ذكاء اصطناعي قد تعالجها خارج الإمارات. ويمكنني طلب حذف الصور في أي وقت بكتابة كلمة حذف هنا.»',
    agree: 'أوافق', name: 'شكرًا لكم. للتوقيع، اكتبوا اسمكم الكامل (اسم ولي الأمر، لا اسم الطفل).',
    photos: 'ممتاز. أرسلوا الآن من 3 إلى 5 صور لـ{name} بمفرده في الصورة وبإضاءة جيدة:\n1. الوجه\n2. الوجه من الجانب\n3. واقفًا، من الرأس إلى القدمين',
    more: 'الصور المستلمة: {n}. نحتاج إلى 3 صور على الأقل، أرسلوا البقية من فضلكم.', enough: 'الصور المستلمة: {n}. يمكنكم إضافة المزيد (5 كحد أقصى) أو الاكتفاء بها.', done: 'هذا كل شيء',
    first: 'لا يمكننا الاحتفاظ بهذه الصورة الآن، فنحن نحتاج إلى موافقتكم أولًا.',
    working: 'شكرًا لكم، اكتمل كل شيء. نعمل الآن على شخصية {name} وسنرسلها إليكم هنا.',
    character: 'هذه شخصية {name}. هل أعجبتكم؟ نبدأ الفيلم فور موافقتكم.', yes: 'أعجبتنا', change: 'نريد تعديلًا',
    note: 'ما الذي تودون تعديله؟ اكتبوه في رسالة واحدة (الشعر، الوجه، الملابس…).', noted: 'وصلنا طلبكم. سنرسل إليكم النسخة الجديدة هنا.',
    film: 'رائع، تم اعتماد الشخصية. نبدأ الآن فيلم {name} وسنرسله إليكم هنا.',
    ready: 'فيلم {name} جاهز. مشاهدة ممتعة لكل العائلة!', watch: 'مشاهدة الفيلم',
    del: 'هل تريدون حذف جميع صور هذا الطلب؟ إن لم تكن الشخصية جاهزة بعد، فسنحتاج إلى صور جديدة.', delyes: 'حذف', delno: 'الاحتفاظ بها', deleted: 'تم حذف الصور.', kept: 'سنحتفظ بالصور.',
    stop: 'حسنًا، لن نراسلكم هنا بعد الآن. سنتابع طلبكم عبر البريد الإلكتروني.', type: 'يمكننا هنا قراءة النصوص والصور فقط.',
    help: 'شكرًا لكم، وصلت رسالتكم إلى فريقنا. سيردون عليكم هنا أو عبر البريد الإلكتروني.', page: 'الخطوات التالية لهذا الطلب في صفحتكم الخاصة، والرابط في رسالتنا الإلكترونية.',
  },
  ur: {
    consent: 'تصاویر سے پہلے ہمیں آپ کی اجازت چاہیے:\n\n"میں اس بچے کا والد، والدہ یا قانونی سرپرست ہوں۔ میں اجازت دیتا/دیتی ہوں کہ Swappo (Hannibal General Trading L.L.C - S.P.C) یہاں بھیجی گئی تصاویر صرف اس آرڈر کا کردار اور فلمیں بنانے کے لیے استعمال کرے، ایسے مصنوعی ذہانت کے ٹولز سے جو انہیں UAE سے باہر پراسیس کر سکتے ہیں۔ میں کسی بھی وقت یہاں DELETE لکھ کر تصاویر حذف کروا سکتا/سکتی ہوں۔"',
    agree: 'مجھے منظور ہے', name: 'شکریہ۔ دستخط کے لیے اپنا پورا نام لکھیں (والد یا والدہ کا، بچے کا نہیں)۔',
    photos: 'بہت خوب۔ اب {name} کی 3 سے 5 تصاویر بھیجیں، اچھی روشنی میں اور کسی دوسرے شخص کے بغیر:\n1. چہرہ\n2. ایک طرف سے چہرہ\n3. کھڑے ہوئے، سر سے پاؤں تک',
    more: 'موصول شدہ تصاویر: {n}۔ کم از کم 3 چاہئیں، براہ کرم باقی بھی بھیج دیں۔', enough: 'موصول شدہ تصاویر: {n}۔ آپ مزید بھیج سکتے ہیں (زیادہ سے زیادہ 5) یا یہیں ختم کر سکتے ہیں۔', done: 'بس یہی ہیں',
    first: 'ہم یہ تصویر ابھی نہیں رکھ سکتے، پہلے آپ کی اجازت چاہیے۔',
    working: 'شکریہ، ہمیں سب کچھ مل گیا۔ ہم {name} کا کردار بنا رہے ہیں اور آپ کو یہیں بھیجیں گے۔',
    character: 'یہ رہا {name} کا کردار۔ کیا آپ کو پسند آیا؟ آپ کی منظوری ملتے ہی فلم شروع ہو جائے گی۔', yes: 'بہت پسند آیا', change: 'کچھ بدلنا ہے',
    note: 'کیا بدلنا ہے؟ ایک ہی پیغام میں لکھ دیں (بال، چہرہ، کپڑے…)۔', noted: 'ہم نے نوٹ کر لیا۔ نیا کردار آپ کو یہیں بھیجیں گے۔',
    film: 'زبردست، کردار منظور ہو گیا۔ ہم {name} کی فلم شروع کر رہے ہیں اور آپ کو یہیں بھیجیں گے۔',
    ready: '{name} کی فلم تیار ہے۔ سب مل کر لطف اٹھائیں!', watch: 'فلم دیکھیں',
    del: 'کیا اس آرڈر کی تمام تصاویر حذف کر دیں؟ اگر کردار ابھی نہیں بنا تو ہمیں نئی تصاویر درکار ہوں گی۔', delyes: 'حذف کریں', delno: 'رہنے دیں', deleted: 'تصاویر حذف ہو گئی ہیں۔', kept: 'تصاویر محفوظ رہیں گی۔',
    stop: 'ٹھیک ہے، اب ہم یہاں پیغام نہیں بھیجیں گے۔ آپ کا آرڈر ای میل کے ذریعے جاری رہے گا۔', type: 'یہاں ہم صرف تحریر اور تصاویر دیکھ سکتے ہیں۔',
    help: 'شکریہ، آپ کا پیغام ہماری ٹیم تک پہنچ گیا ہے۔ وہ یہاں یا ای میل پر جواب دیں گے۔', page: 'اس آرڈر کے اگلے مراحل آپ کے نجی صفحے پر ہیں، لنک ہماری ای میل میں ہے۔',
  },
  ru: {
    consent: 'Перед отправкой фотографий нам нужно ваше согласие:\n\n«Я родитель или законный представитель этого ребёнка. Я разрешаю Swappo (Hannibal General Trading L.L.C - S.P.C) использовать присланные сюда фотографии только для создания персонажа и фильмов этого заказа с помощью инструментов искусственного интеллекта, которые могут обрабатывать их за пределами ОАЭ. Я могу в любой момент удалить фотографии, написав здесь УДАЛИТЬ.»',
    agree: 'Я согласен(на)', name: 'Спасибо. Вместо подписи напишите свои имя и фамилию (родителя, не ребёнка).',
    photos: 'Отлично. Теперь пришлите от 3 до 5 фотографий ({name}), без других людей, при хорошем свете:\n1. лицо\n2. профиль\n3. в полный рост',
    more: 'Получено фотографий: {n}. Нужно не меньше 3, пришлите, пожалуйста, остальные.', enough: 'Получено фотографий: {n}. Можно добавить ещё (не больше 5) или закончить.', done: 'Это всё',
    first: 'Мы пока не можем сохранить это фото: сначала нужно ваше согласие.',
    working: 'Спасибо, у нас всё есть. Мы создаём персонажа ({name}) и пришлём его сюда.',
    character: 'Вот персонаж ({name}). Вам нравится? Мы начнём фильм, как только вы его утвердите.', yes: 'Нравится', change: 'Изменить',
    note: 'Что изменить? Опишите одним сообщением (волосы, лицо, одежда…).', noted: 'Записали. Новую версию пришлём сюда.',
    film: 'Отлично, персонаж утверждён. Мы начинаем фильм ({name}) и пришлём его сюда.',
    ready: 'Фильм ({name}) готов. Приятного просмотра всей семьёй!', watch: 'Смотреть фильм',
    del: 'Удалить все фотографии этого заказа? Если персонаж ещё не создан, понадобятся новые.', delyes: 'Удалить', delno: 'Оставить', deleted: 'Фотографии удалены.', kept: 'Фотографии остаются.',
    stop: 'Хорошо, больше не будем писать сюда. Заказ продолжится по электронной почте.', type: 'Здесь мы можем прочитать только текст и фотографии.',
    help: 'Спасибо, ваше сообщение передано нашей команде. Вам ответят здесь или по электронной почте.', page: 'Следующие шаги этого заказа на вашей личной странице: ссылка в нашем письме.',
  },
};

export function say(lang: string, key: string, vars: Record<string, string | number> = {}) {
  const s = (T[lang] ?? T.en)[key];
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}
export const ALL = T;

// One word alone, in any language: a parent may not write in the order's language.
export const STOP = /^\s*(stop|unsubscribe|arr[eê]t(er|ez)?|توقف|ايقاف|إيقاف|روک(یں|و)|стоп)\s*[.!]?\s*$/i;
export const DELETE = /^\s*(delete|supprimer|حذف|احذف|удалить)\s*[.!]?\s*$/i;
