# Real WhatsApp-ın aktivləşdirilməsi

Meta hesabına cavabdeh şəxs və server administratoru üçündür. Bu addımlar hələ canlı sınanmayıb. Meta-nın ekranları və qaydaları dəyişə bilər, əsas mənbə [Meta-nın başlanğıc təlimatıdır](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started).

**Şərtlər:** təşkilatın yazılı icazəsi, [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) üzrə işləyən HTTPS domen, telefonunda sınağa razılıq verən şəxs.

## 1. Meta hesabı

1. Meta Business hesabı təşkilatın adına olmalıdır, şəxsi hesab adına yox. Ən azı iki səlahiyyətli admin təyin edin.
2. [developers.facebook.com](https://developers.facebook.com)-da tətbiq yaradın və WhatsApp-ı əlavə edin.
3. Meta biznesin təsdiqini tələb edə bilər. Vəziyyəti Business parametrlərində yoxlayın və bunun üçün vaxt ayırın.

## 2. Nömrə

| Variant | Nə vaxt | Qeyd |
|---|---|---|
| **Meta-nın test nömrəsi** (əvvəl bunu seçin) | İlk sınaq | SMS təsdiqi lazım deyil. Sınaqda iştirak edən nömrəni Meta panelində alıcı kimi əlavə edin |
| Təşkilatın nömrəsi | Real istifadə | SMS və ya zənglə təsdiqlənir. 6 rəqəmli PIN qurulur, onu itirməyin |

Əvvəlki cəhddə SMS kodu gəlməyib. Test nömrəsi kodu və qoşulmanı bu problemdən asılı olmadan yoxlamağa imkan verir. Real nömrə üçün zənglə təsdiqi də sınayın.

## 3. Açar

Paneldəki müvəqqəti açar tez bitir. Daimi açar üçün Business parametrlərində "system user" yaradın, ona tətbiqi və WhatsApp hesabını təyin edin, `whatsapp_business_messaging` və `whatsapp_business_management` icazələri ilə açar yaradın. Meta-nın təlimatında əlavə olaraq `business_management` də göstərilir.

## 4. Serverdə `.env`

| Dəyişən | Haradan |
|---|---|
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp → API Setup (telefon nömrəsi yox, ID) |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | WhatsApp → API Setup |
| `WHATSAPP_APP_SECRET` | App settings → Basic |
| `WHATSAPP_ACCESS_TOKEN` | 3-cü addım |
| `WHATSAPP_VERIFY_TOKEN` | Özünüz yaradın: `openssl rand -hex 32` |
| `WHATSAPP_PUBLIC_HOST` | Domen, `https://` olmadan. Caddy-dəki ilə eyni |
| `WHATSAPP_API_VERSION` | `v27.0`. Meta-nın həmin versiyanı dəstəklədiyini yoxlayın |
| `WHATSAPP_ENABLED` | `1` |
| `WHATSAPP_REAL_AUTHORIZED` | Hələ `0` |

Açarları mesaj, e-poçt və ya sənədlə göndərməyin, birbaşa serverdə yazın. Sonra `systemctl restart polis-ai`.

## 5. Webhook

1. Admin panel → WhatsApp: "WhatsApp aktivdir" işarələnsin, rejim "Lokal sınaq" qalsın.
2. Meta panelində WhatsApp → Configuration:
   - Callback URL: `https://DOMEN/webhooks/whatsapp`
   - Verify token: `.env`-dəki `WHATSAPP_VERIFY_TOKEN`
3. Təsdiqdən sonra **`messages`** sahəsinə abunə olun.
4. WhatsApp hesabının (WABA) tətbiqə bağlandığını yoxlayın. Meta hər WABA üçün ayrıca [`subscribed_apps` abunəliyi](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/manage-webhooks/) tələb edir.

## 6. Razılıqlı sınaq

Razılıq verənin adını, tarixi və sınağın müddətini yazılı qeyd edin. Yalnız həmin nömrə ilə işləyin.

1. Administratorun razılığı ilə `.env`-də `WHATSAPP_REAL_AUTHORIZED=1`, sonra serveri yenidən başladın.
2. Admin panel → WhatsApp: rejim "Real Meta Cloud API", saxlayın, "Bağlantını yoxla". Status "Qoşulub" olmalıdır.
3. Sınaq nömrəsindən botun nömrəsinə yazın və nəticələri qeyd edin:

| Mesaj | Gözlənilən |
|---|---|
| Salam | Salamlama və menyu |
| Polis Akademiyası nə vaxt yaradılıb? | FAQ cavabı və mənbə |
| Bazada olmayan sual | "Məlumat tapa bilmədim" və əlaqə |
| Uydurma FİN yazılmış sual (real FİN yox) | Şəxsi məlumat xəbərdarlığı |
| Eyni sual iki dəfə | Hər mesaja bir cavab, dublikat yoxdur |

4. Paneldə göndərilmə, çatdırılma və oxunma saylarını, `uncertain` sayının 0 olduğunu yoxlayın.

Bot yalnız ona yazana cavab verir. Meta-nın qaydasına görə istifadəçinin son mesajından sonra 24 saat ərzində adi mesaj göndərmək olar, bot bu çərçivədə işləyir.

AI aktivdirsə, real mesajlar ödənişli çağırış yaradır. İlk sınağı AI söndürülmüş halda edin.

## 7. Dayandırma və geri qaytarma

Ən sürətlidən başlayaraq:

1. Admin panel → WhatsApp: "WhatsApp aktivdir" işarəsini götürüb saxlayın.
2. `.env`-də `WHATSAPP_REAL_AUTHORIZED=0` və `WHATSAPP_ENABLED=0`, sonra `systemctl restart polis-ai`.
3. Meta panelində `messages` abunəliyini ləğv edin.
4. Açar sızıbsa, Meta-da dərhal ləğv edib yenisini yaradın.

**Diqqət:** `WHATSAPP_APP_SECRET`, WABA ID və ya nömrə ID-si dəyişəndə növbədəki mesajlar oxunmaz olur. Əvvəl paneldə növbənin boş olduğunu yoxlayın. Test nömrəsindən real nömrəyə keçid də belədir.
