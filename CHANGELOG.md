# Dəyişiklik tarixçəsi

## MVP-1.5.4 — 20 dekabr 2026

- Söhbət rejimində AI "yalnız", "ayrılmadan" və ya "istisna" şərtini yazmayanda cavab itmir: təkrar sorğu çatmayan sözü AI-yə deyir, yenə alınmasa, FAQ-ın həmin cümləsi cavabın sonuna əlavə olunur.
- Gemini dəqiqəlik limitə görə çağırışı rədd edəndə (429) bot qısa müddət gözləyib təkrar cəhd edir, eyni anda ən çox 2 çağırış göndərir və buna görə AI-ni 60 saniyəlik dayandırmır. Öz dəqiqəlik limitimiz 20-dən 12-yə endirilib.

## MVP-1.5.3 — 19 dekabr 2026

- MVP: bütün "məlumat yoxdur" cavabları (tapılmayan sual, AI-nin "məlumatım yoxdur" cavabı) eyni qısa telefonlu mətndir, "Rəsmi əlaqə" bloku və link yoxdur.
- MVP: təsdiqlənməmiş və ya köhnəlmiş FAQ-a düşən sualda sənəd adı və link əvəzinə qısa mətn çıxır: "Bu barədə hazırda dəqiq məlumatım yoxdur. Ətraflı öyrənmək üçün Akademiyaya zəng edə bilərsiniz: (012) 454-34-57." Söhbət rejimində AI əvvəlcə açıq FAQ-lar arasında cavab axtarır; gizli FAQ-ın mətni AI-yə getmir. Veb çatda da "mənbə" yazanda son mövzunun linki verilir.
- WhatsApp və simulyatorda mənbə, link və tədris ili hər cavabın altında göstərilmir. Mənbə yalnız cavab verilə bilməyəndə, cavab çox uzun olanda və ya istifadəçi "mənbə"/"link" yazanda çıxır. Tədris ili cavab mətnində yoxdursa əlavə olunur. "Bazadakı yoxlama tarixi" artıq istifadəçiyə göstərilmir. Veb çat dəyişməyib.
- Simulyatorda Enter mesajı göndərir, Shift+Enter yeni sətir açır.

## MVP-1.5.2 — 17 dekabr 2026

- Söhbət rejimində FAQ-a açıq-aydın uyğun gələn sual bir çağırışla cavablanır. AI həmin FAQ-ı uyğun saymasa, bütün siyahıya baxılır.

## MVP-1.5.1 — 17 dekabr 2026

- Söhbət rejimində FAQ-ı sabit qayda yox, AI seçir. Yalnız FAQ sualının eynisi və "Bəs qiyabi?" kimi davam sualı birbaşa tanınır.
- Koddakı sabit FAQ nömrəsi yalnız həmin FAQ-ın sualı dəyişməyibsə işləyir.
- FAQ seçimi alınmasa, bir dəfə təkrarlanır; yenə alınmasa, bot "məlumat yoxdur" demir.
- Sorğunun ölçü limiti 20000-dir.

## MVP-1.5.0 — 17 dekabr 2026

- Söhbət rejimində FAQ-ları AI mənaya görə özü seçir: əvvəl göstərilə bilən FAQ suallarının siyahısından ən çoxu 5-ni seçir, sonra onlara əsasən cavab yazır. Dəqiq tanınan sualda və salamlaşmada bu addım yoxdur.
- Sorğunun ölçü limiti 5000-dən 10000-ə, dəqiqəlik çağırış limiti 10-dan 20-yə qaldırılıb. Belə sual adətən 2 çağırışdır.
- AI aidiyyəti olmayan mövzu təklif etmir.

## MVP-1.4.2 — 17 dekabr 2026

- Gemini server xətası verəndə AI cavabı üçün 3-cü cəhd edilir. 1 dəqiqəlik fasilə indi ardıcıl 6 xətadan sonra başlayır (əvvəl 3).
- "magistratur", "var yoxsa necə", "demək istədim" kimi yazılışlarda da yaxın FAQ-lar tapılır.
- Söhbət rejimində yalnız mövzunun adı yazılanda AI həmin mövzu haqqında məlumat verir.

## MVP-1.4.1 — 17 dekabr 2026

- "Telefon və ünvan" kimi bir neçə mövzulu sualda hər mövzunun FAQ-ı AI-yə çatır.
- Söhbət rejimində ingiliscə cavab "I" və "may" sözlərinə görə daha rədd edilmir.

## MVP-1.4.0 — 17 dekabr 2026

- `START-WIFI.bat`: çat eyni Wi-Fi-dakı telefonlara açılır (`POLIS_LAN_HOST`, port 49214). Admin, simulyator, webhook, `/healthz` və `/readyz` Wi-Fi-da 404 verir. Yalnız şəxsi IPv4 qəbul olunur, Host/Origin dəqiq yoxlanır, hər IP-yə dəqiqədə 30 sorğu. Standart başlanğıc dəyişməyib.

## MVP-1.3.1 — 17 dekabr 2026

- Söhbət rejimində simulyator və WhatsApp-da "salam"a AI cavab verir. Mövzu menyusu "menyu" yazanda və ya AI cavabı alınmayanda açılır.
- "Qəbul prosesi ilə bağlı necə kömək edə bilərsiniz" kimi ümumi suallarda uyğun FAQ-lar tapılır və AI onlara əsasən cavab yazır.

## MVP-1.3.0 — 17 dekabr 2026

- Yeni "Söhbət" cavab rejimi (admin paneldən seçilir, standart deyil): salamlaşma və ümumi mesajlar da daxil, AI cavab yazır. Akademiya haqqında faktlar yalnız FAQ-dan gəlir, rədd edilən cavab bir dəfə təkrarlanır.
- "Akademiya haqqında məlumat" kimi ümumi sualda ümumi FAQ-lar təklif olunur.

## MVP-1.2.1 — 17 dekabr 2026

- Bot dəqiq cavab seçə bilmədikdə, AI sönülü olduqda, xəta verdikdə və ya AI cavabı yoxlamadan keçmədikdə 2–3 yaxın FAQ sualını təklif edir. Yaxın sual yoxdursa, əvvəlki mesaj qalır.
- "Haqqında nə deyə bilərsən", "danış", "barədə" kimi sözlər axtarışa təsir etmir.

## MVP-1.2.0 — 17 dekabr 2026

- AI xidməti ardıcıl 3 dəfə xəta verəndə 1 dəqiqəlik fasilə edilir, admin paneldə bu görünür.
- AI xətasına görə cavabsız qalan sualda istifadəçiyə "bir az sonra yenidən yazın" deyilir.
- "Akademiyaya necə müraciət edim?" kimi ümumi suala bot iki variant təklif edir: qəbul və ya yazılı müraciət.
  Qiyabi və ya qəbul mövzusundan sonra birbaşa həmin mövzunun cavabı verilir; aktual qəbul məlumatı yoxdursa, elanlar linki göstərilir.
- WhatsApp-da “Menyu” yazanda mövzular açılır. İngilis və rus dilində cavab tapılmayanda şəxsi məlumat xəbərdarlığı əvəzinə uyğun mətn çıxır.
- Admin paneldə ehtiyat nüsxə mesajı "Data qovluğunda yaradıldı" yazır.

## MVP-1.0.0 — 16 dekabr 2026

- README, arxitektura, proqramçı və administrator təlimatları yeni struktura uyğun yazıldı.
- Serverə quraşdırma, WhatsApp aktivləşdirmə təlimatları və qalan şərtlərin siyahısı əlavə olundu.
- Server üçün `.env` nümunəsi əlavə olundu. `POLIS_CONTENT_MODE` yazılmayıbsa, production serveri açılmır.
- systemd servisi açılışda serverin hazır olmasını 30 saniyəyədək gözləyir (əvvəl dərhal uğursuz olurdu).
- Caddy nümunəsində vaxt limitləri düzgün bloka köçürüldü.
- Portativ paketə `START-MVP.bat`, Caddy nümunəsi və sənədlər daxil edildi.

## MVP-0.2.0 — 16 dekabr 2026

- Axtarış: rus bölməsi, "rektor" və rəsmi əlaqə nömrəsi olan FAQ-lar. Sualın cavabsız hissəsi ayrıca bildirilir.
- Admin paneldə status və AI sayğaclarının adları aydınlaşdırıldı.
- `START-MVP.bat` əlavə olundu.

## MVP-0.1.0 — 16 dekabr 2026

- Kod `src/`, `public/`, `config/`, `data/`, `deploy/`, `tests/` qovluqlarına bölündü, Git başladıldı.
- MVP məzmun rejimi və Akademiya üçün yoxlama cədvəli.
- FAQ əsasında AI cavabı, cavab yoxlayıcısı, namizəd FAQ-lar, davam sualları, cavab müddəti statistikası.

## Demo V1.0 — 15 dekabr 2026 (dondurulub)

- Lokal FAQ çatbotu, WhatsApp simulyatoru və admin panel. Final yoxlama: 155/155 test.
