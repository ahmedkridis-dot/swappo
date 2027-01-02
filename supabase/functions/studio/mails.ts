// Emails of Swappo Studio: one short message per step, in the parent's language.
// deno-lint-ignore-file no-explicit-any
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// status → language → [subject, text, button]. {name} = the child's first name.
const T: Record<string, Record<string, [string, string, string]>> = {
  paid: {
    en: ["{name}'s film: send us the photos", 'Thank you, your order is paid. Open your page to give your consent and add three photos. Keep this email: the link is your access to the order.', 'Add the photos'],
    fr: ['Le film de {name} : envoyez-nous les photos', "Merci, votre commande est payée. Ouvrez votre page pour donner votre accord et ajouter trois photos. Gardez cet email : le lien est votre accès à la commande.", 'Ajouter les photos'],
    ar: ['فيلم {name}: أرسلوا إلينا الصور', 'شكرًا لكم، وصلنا ثمن طلبكم. افتحوا صفحتكم لإعطاء موافقتكم وإضافة ثلاث صور. احتفظوا بهذه الرسالة، فالرابط هو وسيلة الدخول إلى طلبكم.', 'إضافة الصور'],
    ur: ['{name} کی فلم: ہمیں تصاویر بھیجیں', 'شکریہ، آپ کے آرڈر کی ادائیگی ہو گئی ہے۔ اجازت دینے اور تین تصاویر شامل کرنے کے لیے اپنا صفحہ کھولیں۔ یہ ای میل سنبھال کر رکھیں، آرڈر تک رسائی اسی لنک سے ہوگی۔', 'تصاویر شامل کریں'],
    ru: ['Фильм для {name}: пришлите фотографии', 'Спасибо, заказ оплачен. Откройте свою страницу, дайте согласие и добавьте три фотографии. Сохраните это письмо: ссылка открывает ваш заказ.', 'Добавить фотографии'],
  },
  character: {
    en: ["{name}'s character is ready", 'Look at the character and tell us if you like it. The film starts once you approve.', 'See the character'],
    fr: ['Le personnage de {name} est prêt', 'Regardez le personnage et dites-nous s\'il vous plaît. Le film commence dès que vous le validez.', 'Voir le personnage'],
    ar: ['شخصية {name} جاهزة', 'شاهدوا الشخصية وأخبرونا إن كانت تعجبكم. نبدأ الفيلم فور موافقتكم.', 'مشاهدة الشخصية'],
    ur: ['{name} کا کردار تیار ہے', 'کردار دیکھیں اور بتائیں کہ آپ کو پسند آیا یا نہیں۔ آپ کی منظوری ملتے ہی فلم شروع ہو جائے گی۔', 'کردار دیکھیں'],
    ru: ['Персонаж для {name} готов', 'Посмотрите на персонажа и скажите, нравится ли он вам. Мы начнём фильм, как только вы его утвердите.', 'Посмотреть персонажа'],
  },
  ready: {
    en: ["{name}'s film is ready", 'Your page now has the film and its QR code. You can share it, or switch it off at any time.', 'Watch the film'],
    fr: ['Le film de {name} est prêt', 'Votre page contient maintenant le film et son QR code. Vous pouvez le partager, ou le couper à tout moment.', 'Regarder le film'],
    ar: ['فيلم {name} جاهز', 'تجدون في صفحتكم الآن الفيلم ورمز QR الخاص به. يمكنكم مشاركته أو إيقافه في أي وقت.', 'مشاهدة الفيلم'],
    ur: ['{name} کی فلم تیار ہے', 'آپ کے صفحے پر اب فلم اور اس کا QR کوڈ موجود ہے۔ آپ اسے شیئر کر سکتے ہیں یا کسی بھی وقت بند کر سکتے ہیں۔', 'فلم دیکھیں'],
    ru: ['Фильм для {name} готов', 'На вашей странице теперь есть фильм и его QR-код. Им можно поделиться или отключить в любой момент.', 'Смотреть фильм'],
  },
};

export function mailFor(o: any, url: string) {
  const t = T[o.status]?.[o.lang] ?? T[o.status]?.en;
  if (!t || !o.email) return null;
  const rtl = o.lang === 'ar' || o.lang === 'ur';
  const put = (s: string, name: string) => s.replace('{name}', () => name);
  return {
    to: [o.email],
    subject: put(t[0], o.kid_name.replace(/[\r\n]+/g, ' ')),
    html: `<div lang="${o.lang}" dir="${rtl ? 'rtl' : 'ltr'}" style="max-width:520px;margin:0 auto;padding:32px 20px;font-family:Inter,Arial,sans-serif;color:#171717;line-height:1.6;text-align:start">
<p style="margin:0 0 20px;font-size:20px;font-weight:800;color:#3B2178">Swappo Studio</p>
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.25">${put(esc(t[0]), `<bdi>${esc(o.kid_name)}</bdi>`)}</h1>
<p style="margin:0 0 24px">${t[1]}</p>
<p style="margin:0 0 32px"><a href="${esc(url)}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:#CF430A;color:#fff;font-weight:700;text-decoration:none">${t[2]}</a></p>
<p style="margin:0;font-size:12px;color:#777">Hannibal General Trading L.L.C - S.P.C, Abu Dhabi, UAE</p></div>`,
  };
}

// What needs a hand on our side. No child's name, no photo: only the order number.
export function teamMailFor(o: any) {
  const what: Record<string, string> = {
    paid: 'Nouvelle commande payée', photos: o.character_note ? 'Retouche du personnage demandée' : 'Photos reçues, personnage à créer',
    production: 'Personnage validé, film à produire', refunded: 'Commande remboursée',
  };
  if (!what[o.status]) return null;
  return {
    to: ['contact@swappo.ae'],
    subject: `Studio${o.livemode ? '' : ' (test)'} : ${what[o.status]}`,
    html: `<p>${what[o.status]}.</p><p>Commande ${esc(o.id)}<br>${esc(o.length)}, ${o.with_4k ? '4K' : 'HD'}, ${o.with_frame ? 'avec cadre' : 'sans cadre'}, ${esc(o.amount_aed)} AED</p>`,
  };
}
