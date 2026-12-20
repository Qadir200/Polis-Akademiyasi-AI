# PROJECT_STATE

Son yenilənmə: 20.12.2026. Son buraxılış MVP-1.5.4 (paket yığılıb və yoxlanıb, xarici şərtlər qalır)

## Cari vəziyyət

| Fakt | Dəyər | Mənbə |
|---|---|---|
| Versiya | MVP-1.5.4 (Git tag: `mvp-1.5.4`, commit `f3bf5d2`). Əvvəlki: `mvp-1.5.3`, `mvp-1.5.2`, `mvp-1.5.1`, `mvp-1.5.0`, `mvp-1.4.2`, `mvp-1.4.1`, `mvp-1.4.0`, `mvp-1.3.1`, `mvp-1.3.0`, `mvp-1.2.1`, `mvp-1.2.0`, `mvp-1.0.0`. FROZEN Demo V1.0 ayrıca qalır | `VERSION` |
| Paket | `exports\Polis-Akademiyasi-AI-MVP-1.5.4.zip`, 6 998 130 bayt, SHA-256 `169602fd4ec76516366fefbc5371dfd8b3ad4f3a8262034a4f750acc6cb7adcd` | Paket yoxlaması, 20.12.2026 |
| Tam test | 293 keçdi, 0 uğursuz | Test: `npm test`, 20.12.2026, commit `f3bf5d2`, `.env` yüklənmədən |
| FAQ | 245: 221 `published`, 20 `needs_review`, 4 `archived`. FAQ-136 və FAQ-145 redaktə olunub, təsdiq gözləyir | Bazaya sorğu (yalnız oxuma), 16.12.2026 |
| Etibarlılıq | 203 `verified`, 22 `partially_verified`, 20 `unverified` | Eyni sorğu |
| WhatsApp rejimi | Aktiv, `demo` | Baza: `wa_settings` |
| AI parametrləri | Gemini aktivdir; OpenAI üçün saxlanmış parametr yoxdur | Baza: `gemini_settings`, `ai_settings` |

## Mərhələlər

| Mərhələ | Vəziyyət | Mənbə |
|---|---|---|
| 1–11: çat, baza, admin, AI yönləndirməsi, WhatsApp demosu, backup, deploy şablonları | Tamamlanıb | Hesabat: 13 dekabr ehtiyat qovluğu |
| 12–13: Gemini düzəlişi, təhlükəsizlik, production yoxlamaları | Tamamlanıb | Kod; test: `phase12_9_1`, `phase13` |
| Demo V1.0 | FROZEN / READY | Hesabat: release ZIP-də `FINAL_DEMO_ACCEPTANCE_REPORT` |
| 15.1–15.2: Real WhatsApp hazırlığı və inteqrasiyası | İstifadəçinin məlumatına görə tamamlanıb; hesabat tapılmayıb | Kod: `WHATSAPP_PUBLIC_HOST`, `appsecret_proof`, bağlantı statusları |
| 15.3: canlı Meta bağlantısının qəbulu | Tamamlandığına sübut yoxdur | Kod, test və tapılan hesabatlarda 15.3 izi yoxdur |
| 16: OpenAI | 6 test saxta provayderlə keçir; canlı API sınağına sübut yoxdur | Test: `phase16.test.mjs` |
| 16.1: yoxlama və deploy yolları | Tamamlanıb: 5 unit faylında 13 yol və release skripti düzəldilib | Test: `phase16_1.test.mjs` (4 test) |
| 16.2: Grounded Answer rejimi | Tamamlanıb, standart olaraq deaktivdir; canlı API ilə sınanmayıb | Test: `phase16_2.test.mjs` (16 test, saxta provayder) |
| MVP-0: Git | Tamamlanıb: lokal repozitoriya, `main` budağı, push yoxdur | `git log` |
| MVP-1: məzmun rejimi və Akademiya üçün Excel | Tamamlanıb; standart rejim `demo` qalır. MVP-də 137 qeyd görünür | Test: `mvp1.test.mjs` (7 test); `export-review.mjs` |
| Grounded real sınağı | `gemini-3.8-flash` 21 s-də cavab verdi (limit 20 s), ona görə Gemini-də grounded mini modelə keçirildi. 8 sualla real sınaq uğurlu olub (8/8) | 3 real diaqnostika sorğusu; istifadəçinin sınağı |
| 16.3: şərtlərin saxlanması, salamlama, MVP mətnləri, test təmizliyi | Tamamlanıb; şərt qaydası real AI ilə yoxlanmalıdır | Test: `phase16_3.test.mjs` (6 test, saxta provayder) |
| 16.4: davam sualları, 2 x 10 s timeout, cavab müddəti statistikası, şərt sözü yoxlaması | Tamamlanıb. 40 sualla real sınaqda istifadəçi 14 ✅, 2 ⚠️, 24 ❌ nəticə görürdü: lokal axtarış çox sərt idi | Test: `phase16_4.test.mjs` (5 test); `exports/ai-sinaq-16-4.md` |
| 16.5: AI üçün namizəd FAQ-lar, sinonimlər, Bəli/Xeyr, tədris ili və 503 düzəlişi | Tamamlanıb. Eyni 40 sualın real təkrarı: 35 ✅, 5 ⚠️, 0 ❌. 20 yeni sualla kor sınaq: 15 ✅, 2 ⚠️, 3 ❌, uydurma cavab yoxdur | Test: `phase16_5.test.mjs` (8 test); `exports/ai-sinaq-16-5.md`, `exports/ai-kor-sinaq.md` |
| MVP-0.2: axtarış düzəlişləri, interfeys mətnləri, `START-MVP.bat` | Kod tamamlanıb. Canlı sınaq natamamdır: 10 çağırış limitində 6 sual AI-yə getdi, 3-ü cavablandı, 2-si Gemini-nin 503/timeout xətası ilə qaldı ("maaş", "metro"), 1-də AI uyğun FAQ tapmadı | Test: `mvp0_2.test.mjs` (7 test, saxta provayder); real çağırışlar 16.12.2026 |
| MVP-1.0: sənədlər, deploy düzəlişləri, portativ paket | Tamamlanıb. Deploy fayllarında tapılıb düzəldilən: açılış yoxlaması server qalxmadan uğursuz olurdu; Caddy vaxt limitləri səhv blokda idi; məzmun rejimi yazılmayanda server demo rejimində açılırdı. Real Linux və Caddy ilə yoxlanmayıb | Test: `mvp1_0.test.mjs` (3 test) |
| MVP-1.1: AI xətası zamanı davranış | Tamamlanıb, versiya nömrəsi dəyişməyib. Ardıcıl 3 uğursuz cəhddən sonra AI 60 saniyə çağırılmır, sonra bir çağırışla yoxlanır. AI-nin FAQ seçməli olduğu sualda xəta olsa, "məlumat tapa bilmədim" əvəzinə "bir az sonra yenidən yazın" deyilir. Açar, kvota və sorğu xətaları fasilə yaratmır. 17.12.2026 canlı sınaqda 5 sual, 5 Gemini çağırışı: hamısı cavablandı (0,8–7,8 s), xəta olmadı, ona görə fasilənin özü canlı görünməyib | Test: `mvp1_1.test.mjs` (4 test, saxta provayder) |
| MVP-1.2: dəqiqləşdirici cavab | Tamamlanıb. Ümumi "necə müraciət edim" sualında bot təxmin etmir, AI çağırmır, iki variant göstərir: qəbul (FAQ-031) və yazılı müraciət (FAQ-224). FAQ-224 gizli olsa, əvvəlki "məlumat tapa bilmədim" cavabı verilir | Test: `mvp1_2.test.mjs` (4 test) |
| MVP-1.2 brauzer sınağı | 17.12.2026, commit `0d69ade`, `mvp` rejimi, AI söndürülü, `.env` yüklənmədən, müvəqqəti data qovluğu, headless Chrome. İşləyir: veb çat (mövzular, dəqiq və səhv yazılmış sual, "Bəs qiyabi?", cavabsız sual, FİN/telefon filtri, iki variantlı dəqiqləşdirmə), admin (giriş/çıxış, axtarış, redaktə, təsdiq, arxiv, AI parametrləri, statistika, ehtiyat nüsxə), simulyator (salamlama, rəqəmli menyu, az/en/ru menyular), 375 px və tünd tema. Tapılan problemlər aşağıda "Brauzer sınağının tapıntıları" bölməsindədir, düzəldilməyib | Əl ilə brauzer sınağı |
| MVP-1.2.0 buraxılışı | Tamamlanıb. Brauzerdə yoxlanıb (`mvp`, AI söndürülü): "Necə müraciət edim?" iki variant və elanlar linki verir; qəbuldan sonra FAQ-031-ə, qiyabidən sonra FAQ-082-yə gedir (hər ikisi bağlı qəbul dövrünə aiddir, elanlar linki göstərilir); "Müraciət etdim" dəqiqləşdirmə almır; simulyatorda "Menyu" mövzuları açır; en/ru cavabsız sual "təsdiqlənmiş cavab tapılmadı" alır; ehtiyat nüsxə mesajı "Data qovluğunda". Paket `.env` olmayan `git archive` surətindən yığılıb (CRLF yoxdur), baza real bazanın oxuma rejimli surətindən çıxarılmış nüsxədir: 245 FAQ, statuslar, etibarlılıq və revision 3 real baza ilə eynidir; admin hesabı, tarixçə, statistika və WhatsApp növbəsi boşdur; AI və WhatsApp söndürülüb. Açılmış paketdə manifest 4352/4352 uyğundur; `.env`, açar, log, test, köhnə nüsxə yoxdur; server (`mvp`) açılır, `/healthz` və `/readyz` 200, bir sual cavablandı. Paketin məxfi dəyər yoxlaması `.env` olmadığı üçün işləməyib; əvəzinə açar nümunələri axtarılıb, tapılmayıb. Linux-da və real serverdə sınanmayıb | Paket yoxlaması, 17.12.2026 |
| MVP-1.2.1: yaxın FAQ sualları | Tamamlanıb. Səbəb: istifadəçinin sınağında "təqaüd haqqında nə deyə bilərsən" sualında AI cavabı şərt yoxlamasından keçmədi, "magistratura haqqında məlumat" sualında Gemini cavab vermədi. İndi AI sönülü olanda, xəta verəndə və ya cavabı rədd ediləndə 2–3 yaxın FAQ sualı təklif olunur; AI "uyğun məlumat yoxdur" desə, əvvəlki mesaj qalır. AI-siz 35 adi sualdan 23-ü təklif, 7-si birbaşa cavab, 5-i "tapa bilmədim" aldı. Paket açılıb yoxlanıb: manifest 4352/4352, 245 FAQ real baza ilə eyni, admin hesabı yoxdur, server AI-siz 10 sualı gözlənilən kimi cavabladı. Yeni təkliflər brauzerdə və real AI ilə yoxlanmayıb | Test: `mvp1_2_1.test.mjs` (5 test) |
| MVP-1.3.0: Söhbət rejimi (`chat`) | Kod tamamlanıb, admin paneldən seçilir, real bazada hələ seçilməyib. AI salamlaşma daxil, adi mesajlara da cavab yazır; faktlar yalnız FAQ-dandır. FAQ tapılmayan mesaj da maskalanıb Gemini-yə gedir. Canlı sınaq: 19 çağırış, təxminən 0,006 $, bazanın surətində. 9 sual AI cavabı aldı (0,8–9,8 s), 4 cəhddə ehtiyat cavab göründü (Gemini 503, timeout, şərt yoxlaması), 3 sual dəqiqədə 10 çağırış limitinə düşüb AI-yə getmədi. "Təqaüd" sualı 3 cəhddə də AI cavabı almadı; tədris ilini sistemin əlavə etməsi bundan sonra yazılıb və yalnız testlə yoxlanıb. Paket AI-siz yoxlanıb: manifest 4352/4352, 245 FAQ real baza ilə eyni, admin hesabı yoxdur. Simulyator və veb çat brauzerdə yoxlanmayıb | Test: `mvp1_3.test.mjs` (8 test, saxta provayder) |
| MVP-1.3.1: "salam" və ümumi suallar | Tamamlanıb. Söhbət rejimini istifadəçi 17.12.2026 real bazada yandırıb, simulyatorda AI cavabı görünüb. Söhbətdə "salam"a AI cavab verir, menyu "menyu" ilə açılır; qəbul haqqında ümumi sualda FAQ-lar AI-yə çatır. Simulyator yolu yaddaşdakı bazada real Gemini ilə sınanıb: 8 çağırış, təxminən 0,0045 $; salam, necəsən, təqaüd, qəbul (2 variant) və bazada olmayan sual düzgün cavablandı. Paket AI-siz yoxlanıb. Real WhatsApp yolu sınanmayıb. İstifadəçi 17.12.2026 bu versiyanı simulyatorda sınayıb qəbul edib; bu, Akademiyanın məzmun təsdiqi deyil | Test: `mvp1_3.test.mjs` (10 test, saxta provayder) |
| MVP-1.4 (1-ci mərhələ): Wi-Fi-dan çat | Kod hazırdır, MVP-1.4.0 ilə buraxılıb. `START-WIFI.bat` və `POLIS_LAN_HOST`: çat eyni Wi-Fi-dakı telefonlara açılır (port 49214), admin, simulyator, webhook, `/healthz`, `/readyz` Wi-Fi-da 404. Yalnız şəxsi IPv4, dəqiq Host/Origin, IP üzrə dəqiqədə 30 sorğu (yaddaşda, ən çox 1000 IP). Dinləyici bu kompüterin Wi-Fi ünvanında testdə sınanıb; real telefonla sınanmayıb, firewall icazəsi istifadəçinindir. | Test: `mvp1_4.test.mjs` (8 test); tam test 257/257, 17.12.2026, `.env` yüklənmədən |
| MVP-1.4.0 buraxılışı | Tamamlanıb. Açılmış paket AI-siz yoxlanıb: manifest uyğundur, FAQ-lar real baza ilə eynidir, admin hesabı yoxdur, AI və WhatsApp söndürülüb, server bu kompüterin Wi-Fi ünvanında çatı açır, admin və webhook orada 404 verir. **Yoxlanmayıb:** real telefon (istifadəçi sınağı təxirə salıb) və `START-WIFI.bat`-ın başdan sona işləməsi | Paket yoxlaması, 17.12.2026 |
| MVP-1.4.1: AI yoxlaması və iki düzəliş | Tamamlanıb. MVP-1.4.0 Söhbət rejimində 16 sualla real sınaq (17 çağırış, təxminən 0,01 $): 11 düzgün, 3 "məlumat yoxdur", 2 zəif, uydurma fakt tapılmadı. Zəif ikisi düzəldilib: telefon və ünvan sualı, ingiliscə cavab. Təkrar real sınaqda (5 çağırış) ikisi də düzgün cavablandı. Paket AI-siz yoxlanıb | Test: `mvp1_3.test.mjs` (12 test, saxta provayder) |
| MVP-1.4.2: Gemini server xətası | Tamamlanıb. Səbəb: istifadəçinin iki magistratura sualında Gemini server xətası verdi, 3 xətadan sonra fasilə başladı, yaxın sual da tapılmadı. İndi server xətasında 3-cü cəhd var, fasilə 6 xətadan sonra başlayır, belə yazılışlarda yaxın FAQ-lar tapılır. Real sınaq (7 çağırış, təxminən 0,004 $): hər iki sual cavablandı; sonra göstərişin iki cümləsi qısaldılıb, son mətn real AI ilə təkrar yoxlanmayıb. 3-cü cəhd canlı xəta ilə yoxlanmayıb, yalnız testlə | Test: `mvp1_3.test.mjs` (14 test), `mvp1_1.test.mjs` |
| MVP-1.5.0: FAQ-ları AI seçir | Tamamlanıb. Səbəb: "akademiyanın üstünlükləri" sualında sözə görə axtarış aidiyyətsiz FAQ-lar göndərirdi. İstifadəçinin razılığı ilə `maxInputTokens` 10000, `maxApiAttemptsPerMinute` 20 edilib. 25 sərbəst sualla real sınaq: 15 uyğun cavab, 7 "məlumat yoxdur" (FAQ gizlidir və ya yoxdur), 3 zəif; FAQ ilə tutuşdurmada uydurma tapılmadı. Göstəriş düzəldiləndən sonra 3 zəif sual cavablandı; qalan 22-dən yalnız 4-ü yeni göstərişlə təkrar yoxlanıb. Cəmi 64 çağırış, təxminən 0,055 $. Paket AI-siz yoxlanıb | Test: `mvp1_3.test.mjs` (19 test, saxta provayder) |
| MVP-1.5.1: FAQ dəyişəndə uyğunlaşma | Tamamlanıb. Söhbətdə sabit qaydaların yerinə FAQ-ı AI seçir; sabit nömrələr yalnız FAQ-ın sualı dəyişməyibsə işləyir; `maxInputTokens` istifadəçinin razılığı ilə 20000-dir. Yaddaşdakı bazada real Gemini ilə sınaq (27 çağırış, təxminən 0,02 $): yeni, dəyişmiş və başqa mövzuya keçirilmiş FAQ-lar düzgün nəzərə alındı. Sınaqda tapılan iki xəta (davam sualının mövzusu, alınmayan seçimdən sonra "məlumat yoxdur") düzəldilib. 1.5.0-ın 25 sualı bu versiyada təkrar edilməyib. Cavab müddəti 1–21 s. Paket AI-siz yoxlanıb | Test: `mvp1_3.test.mjs` (24 test, saxta provayder) |
| MVP-1.5.2: sürət | Tamamlanıb. Aydın sual bir çağırışla cavablanır. Eyni 8 sualla real ölçmə (27 çağırış, təxminən 0,023 $): 1.5.1 orta 11,1 s və 18 çağırış, 1.5.2 orta 4,4 s və 9 çağırış; 8 cavabın hamısı AI ilə yazıldı. Ölçmə kiçikdir, Gemini-nin öz müddəti 1–6 s arasında dəyişir; bağlantı yoxlamasında daimi ləngimə tapılmadı. Paket AI-siz yoxlanıb | Test: `mvp1_3.test.mjs` (24 test, saxta provayder) |
| `npm start` | 18.12.2026: istifadəçinin istəyi ilə `npm start` `START-MVP.bat`-ı açır (MVP, `.env`, AI işləyir, yalnız Windows); köhnə davranış `npm run demo`-dur. Məşğul port mesajı və `npm run demo` yoxlanıb; tam açılış yoxlanmayıb, çünki 49213-də istifadəçinin serveri işləyirdi. Paket yenidən yığılmayıb | `package.json` |
| İstifadəçi yoxlaması | 18.12.2026: istifadəçi WhatsApp simulyatorunda 10 sual yoxladı, hamısı gözlənilən kimi; "salam" ilk dəfə AI gecikdiyi üçün menyu verdi, təkrarda AI cavab verdi. Yoxlama başqa seansın commit olunmamış dəyişiklikləri (mənbə və tədris ili göstərilməsi) ilə birlikdə aparılıb | İstifadəçinin ekran şəkilləri |
| Simulyator görünüşü | 18.12.2026: istifadəçinin icazəsi ilə admin WhatsApp simulyatoru real WhatsApp-a oxşadıldı: status zolağı (real saat), ← 📹 📞 ⋮ başlıq, boz avatar, quyruqlu qabarcıqlar, ☺ 📎 📷 olan yazı zolağı, boş halda 🎤, yazanda ➤. Simvollar yalnız görünüşdür. Açıq və qaranlıq görünüş müvəqqəti bazada brauzerdə yoxlanıb. Başqa seansın commit olunmamış Enter dəyişikliyi commit-ə daxil edilməyib | `public/admin.css`, `public/admin.js` |
| Simulyator forması | 18.12.2026: istifadəçinin nümunəsinə görə telefon dar və hündür edildi (kamera yeri, aşağıda xətt), başlıqda 🔍 ⋮, yazı zolağında ☺ 📎 🎤, sürüşdürmə zolağı gizlədildi, "Qaranlıq görünüş" düyməsi çıxarıldı. Loqo istifadəçinin istəyi ilə əlavə edilmədi. Müvəqqəti bazada brauzerdə yoxlanıb | `public/admin.css`, `public/admin.js` |
| Buraxılmamış (18.12.2026): WhatsApp-da mənbə yalnız lazım olanda, simulyatorda Enter | Kod tamamlanıb, commit `c8d5ccf`, paket yoxdur. Mənbə və link yalnız cavab verilməyəndə, uzun cavabda və "mənbə"/"link" sorğusunda; tədris ili cavabda yazılmayanda; yoxlama tarixi göstərilmir. Brauzerdə və real AI ilə yoxlanmayıb. Tam test 275/275, `.env` yüklənmədən | Test: `mvp1_5_3.test.mjs` (4 test), `phase5.test.mjs` |
| Buraxılmamış (18.12.2026): gizli FAQ-a insani cavab | Kod tamamlanıb. MVP-də gizli və köhnəlmiş FAQ telefonlu qısa mətn verir (sənəd adı, link yoxdur); Söhbətdə AI əvvəlcə açıq FAQ-lar arasında axtarır, gizli FAQ-ın mətni getmir; veb çatda da "mənbə". Yaddaşdakı bazada real Gemini: 6 sual, 17 çağırış, təxminən 0,015 $ (dəqiq məbləğ çap olunmayıb), 7–13 s. 2 sual telefonlu mətn aldı, 2-si açıq FAQ-dan cavab aldı, 1 sual (gizli FAQ-a düşmədi) AI-nin "məlumat yoxdur" mətnini, 1 sual AI cavabı rədd olunduqdan sonra 2 yaxın açıq sual aldı. "İmtahan dili" cavabını insan yoxlamalıdır. Brauzerdə yoxlanmayıb | Test: `mvp1_5_4.test.mjs` (6 test); tam test 281/281 |
| Buraxılmamış (18.12.2026): vahid "məlumat yoxdur" cavabı | Kod tamamlanıb. MVP-də tapılmayan sual və AI-nin "məlumatım yoxdur" cavabı da telefonlu qısa mətn verir, "Rəsmi əlaqə" bloku və link yoxdur. Real AI ilə yoxlanmayıb | Test: `mvp1_5_4.test.mjs` (7 test); tam test 282/282 |
| MVP-1.5.3 buraxılışı | Tamamlanıb. Yuxarıdakı üç buraxılmamış dəyişiklik, yeni simulyator görünüşü və `npm start` bu versiyadadır. Paket `.env` olmayan `git archive` surətindən yığılıb; baza real bazanın oxuma rejimli surətidir: 245 FAQ (221/20/4), məzmun real baza ilə eyni; admin hesabı, tarixçə, statistika, WhatsApp hadisələri boşdur; AI və WhatsApp söndürülüb. Açılmış paketdə manifest 4354/4354 uyğundur, `.env`, log, test yoxdur, ZIP yolları `/` ilədir. Server (`mvp`, `.env`-siz) açıldı: `/healthz` və `/readyz` 200, ünvan sualı FAQ-209-dan cavablandı, bazada olmayan sual telefonlu mətn aldı, səhifədə "Demo" sözü yoxdur. Real AI, Linux və real serverdə sınanmayıb | Paket yoxlaması, 19.12.2026 |
| Buraxılmamış (20.12.2026): Gemini limiti (429) | Kod tamamlanıb, commit `b122886`. 429-da bot Gemini-nin dediyi qədər (deyilməyibsə 5 s) gözləyir; 429 artıq 60 saniyəlik fasilə yaratmır; günlük kvota bitəndə təkrar cəhd yoxdur; eyni anda ən çox 2 çağırış gedir, qalanları növbədədir; bir sual limitə və növbəyə görə cəmi ən çox 15 s gözləyir, sonra ehtiyat cavab alır. Öz dəqiqəlik limitimiz də belə işləyir; 20-dən 12-yə endirilib, çünki ölçmədə 15 çağırışdan sonra 429 gəldi (Gemini limitinin 15 olması təxmindir, AI Studio-da yoxlanmayıb). Real Gemini ilə yoxlanmayıb. Məlum qalıq: 429 alan çağırışın ehtiyat xərci gündəlik büdcədən geri qaytarılmır | Test: `rate_limit.test.mjs` (8 test, saxta provayder) |
| AI ölçməsi (20.12.2026, kod dəyişməyib) | Real bazanın surətində, real Gemini ilə, `b122886`-dan əvvəlki kodla: 45 sualdan 42-si ölçülüb (xərc həddi doldu). `gemini-3.5-flash-lite`: 37 uyğun, 4 qismən, 1 tapılmadı, səhv və uydurma görünmədi; orta 4,8 s, ən çoxu 12,4 s. Qismənlərdən 3-ündə AI cavabını şərt yoxlaması (`CONDITION`) rədd edib. `gemini-3.8-flash` 8 çağırışın 8-ində vaxt həddini aşdı (2-sində hədd 40 s idi), keyfiyyəti ölçülmədi. Xərc ən çoxu 0,239 $. Qiyməti Claude verib, Akademiya yoxlamayıb | `exports/ai-eval-2026-12-20.md` (Git-də yoxdur) |
| Buraxılmamış (20.12.2026): şərt sözü çatmayan cavab | Kod tamamlanıb, yalnız Söhbət rejimi. Təkrar sorğu çatmayan sözü AI-yə deyir (`missed`); ikinci cəhd alınmasa, FAQ-ın həmin cümləsi əlavə olunur (`CONDITION_ADDED`). Bazanın surətində real Gemini: 10 sual, 21 çağırış, ölçülən 0,017 $ (ehtiyatla ən çoxu 0,022 $); şərtə görə rədd olunan cavab qalmadı, 8 sual cavab aldı. Yalnız 1 sual bu yolu işlətdi ("Is the education free?"), orada AI ipucunu nəzərə almadı, cümləni sistem əlavə etdi; ziddiyyət görünmədi. 2 sual FAQ olduğu halda "məlumat yoxdur" aldı, səbəbi ayrıdır və düzəldilməyib: "bes nece il cekir" (qiyabidən sonra, FAQ-102) və "reisin muavini ne vaxt qebul edir" (FAQ-218) | Test: `condition.test.mjs` (3 test); tam test 293/293 |
| MVP-1.5.4 buraxılışı | Tamamlanıb. Gemini limiti (429) və şərt sözü düzəlişləri bu versiyadadır. Paket `.env` olmayan surətdən yığılıb, AI-siz yoxlanıb: manifest 4354/4354; açar, log, test, şəxsi ad və yol yoxdur; FAQ-lar real baza ilə eynidir; admin hesabı, statistika, tarixçə boşdur. Paketin kodu ilə 293 testdən 290-ı keçdi, 3-ü paketə qoyulmayan release skriptinin testidir. 136 görünən FAQ-ın hamısı öz cavabını verdi, 109 gizli FAQ-ın mətni sızmadı. Admin: giriş, redaktə, təsdiq, ehtiyat nüsxə, Excel ixracı işləyir; çat, bütün admin bölmələri və simulyator brauzerdə açılır. Real AI bu paketlə, Linux və real server sınanmayıb. **Qalıqlar:** dərc olunmuş 221 FAQ-dan 85-i göstərilmir (61 bağlanmış qəbul dövrünə aiddir, 22 `partially_verified`, 2 ID siyahısı ilə saxlanılıb: FAQ-142, FAQ-166); AI söndürüləndə veb çatda "salam" telefonlu "məlumat yoxdur" mətni alır; admin → WhatsApp səhifəsindəki "Yoxlanılan məzmun" və "Mənbəli cavab" kartları köhnə davranışı təsvir edir | Paket yoxlaması, 20.12.2026 |
| Təmizlik (20.12.2026) | İstifadəçinin təsdiqi ilə silinib: 1.5.2 və 1.5.3 ZIP-ləri, `ai-sinaq-16-4.md`, `ai-sinaq-16-5.md`, `ai-kor-sinaq.md`, `NUMAYIS_SSENARISI.md`, `.claude/launch.json`. Köhnə sətirlərdə bu hesabatlara istinadlar tarix üçün qalır | `exports/` |
| 17: server, domen, 24/7 | Təlimat hazırdır (`DEPLOYMENT_GUIDE.md`), quraşdırma başlanmayıb | İstifadəçinin yol xəritəsi |
| 18: FAQ məzmununun yenilənməsi | Başlanmayıb | İstifadəçinin yol xəritəsi |
| 19: Production V1.0 | Başlanmayıb | İstifadəçinin yol xəritəsi |

## Blocker-lər

Kimdən nə lazımdır: [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md).

| Blocker | Mənbə |
|---|---|
| Meta hesabı, nömrə təsdiqi, açıq HTTPS ünvanı və razılıqlı test nömrəsi lazımdır | İstifadəçinin məlumatı |
| Akademiya məzmunu yoxlamalıdır: 241 qeyd, onlardan 129-u riskli | `exports/FAQ_YOXLAMA_2026-12-16.xlsx` |
| Grounded cavabların mənasını insan yoxlamalıdır: validator rəqəm, link və buraxılmış şərt sözünü tutur, dəyişmiş mənanı tutmur | Kod: `src/grounded-answer.mjs` |
| Real mesaj, ödənişli API və deployment üçün administrator razılığı lazımdır | İş qaydası: `CLAUDE.md` |

## Akademiyadan dəqiqləşdirilməli

| FAQ | Sual | Niyə |
|---|---|---|
| FAQ-131 | Akademiya FAQ-131-i təsdiqləsin: qiyabi qəbul yalnız polis əməkdaşları üçündürmü? | Qeyd 2026/2027 elanına əsaslanır və "Bəs qiyabi?" qəbul sualının cavabıdır. FAQ-102 yalnız müddəti deyir, kimin müraciət edə biləcəyini yazmır |

## Gözləyən FAQ düzəlişləri

**17.12.2026:** istifadəçinin qərarı ilə təxirə salınıb, suallar gələcəkdə dəyişə bilər.

Bunları istifadəçi admin paneldə edir. Səbəb: eyni alternativ sual iki FAQ-da olanda sistem "ziddiyyət" cavabı verir. Düzəlişlər müvəqqəti bazada sınanıb.

**Təsdiq gözləyir:** FAQ-136 və FAQ-145 redaktə olunub və düzgün saxlanılıb, amma `needs_review` statusundadır. Təsdiqlənənədək istifadəçiyə görünmürlər.

**Hələ redaktə olunmayıb:**

| FAQ | Cüt | Köhnə sətir | Yeni | Aktuallıq növü | Qüvvəyə minmə – son tarix | Saxlayandan sonra təsdiq |
|---|---|---|---|---|---|---|
| 244 | 073 | Sənəd qəbulu nə vaxt başlayır? | silinir | Qəbul dövrünə bağlı məlumat | 15.12.2025 – 22.02.2026 | Bəli |
| 126 | 077 | Kursantlar harada yaşayır? | silinir | Ümumi məlumat | boş | Bəli |
| 084 | 095 | Hansı fənlərdən imtahan verilir? | DİO əməkdaşları hansı fənlərdən imtahan verir? | Ümumi məlumat | boş | Bəli |
| 095 | 084 | Hansı fənlərdən imtahan verilir? | Doktoranturada hansı fənlərdən imtahan verilir? | Qəbul dövrünə bağlı məlumat | 21.05.2026 – 30.06.2026 | Bəli |
| 119 | 142 | Daxili intizam qaydalarını kim təsdiqləyir? | silinir | Ümumi məlumat | boş | **Xeyr**: təsdiq hazırda gizli olan qeydi istifadəçilərə açar |
| 140 | 200 | İxtisasartırma fakültəsi nə edir? | silinir | Ümumi məlumat | boş | Bəli |

FAQ-073, 077, 142 və 200 dəyişmir. Dəyişən qeydlərdə "Alternativ suallar" sahəsinin tam mətni:

```text
FAQ-244
Sənədləri harada qəbul edirlər?
Polis idarəsinə sənəd vermək lazımdır?

FAQ-126
Yataqxana pulsuzdur?
Forma və yemək dövlət hesabınadır?

FAQ-084
Əməkdaşlar üçün neçə sual verilir?
İmtahan neçə saatdır?
DİO əməkdaşları hansı fənlərdən imtahan verir?

FAQ-095
Doktoranturada hansı fənlərdən imtahan verilir?
Fəlsəfə imtahanı necə qiymətləndirilir?
İxtisas imtahanı kim tərəfindən keçirilir?

FAQ-119
Daxili intizam qaydaları nədir?
Gündəlik rejim necədir?

FAQ-140
Polis rəhbərləri üçün kurslar var?
Kursların müddəti nə qədərdir?
```

## Axtarış boşluqları

Qalır: "Akademiya haqqında məlumat" kimi mövzusuz sual və "gün rejimi", "dövlət kursantlara nə verir", "geyim verirlər" sualları AI-siz təklif almır.

MVP-1.2-də düzəldilib: "Akademiyaya necə müraciət edim" dəqiqləşdirici cavab alır.

MVP-0.2-də düzəldilib: "rektor" rəisi tapır; "Rusca bölmə var?" FAQ-112-ni tapır; rəsmi telefon və e-poçtu olan FAQ-lar (026, 210, 211, 224, 237, 245) AI-yə gedə bilir.

Qalır:
- "X barədə təsdiqlənmiş məlumat yoxdur" qeydi real AI ilə yalnız bir dəfə çıxıb və səhv idi ("Rektor kimdir?"). Düzəldilib. 17.12.2026 canlı sınaqda "rektor" sualında qeyd çıxmadı, "metro" sualında düzgün çıxdı.
- FAQ-144, 160, 182, 186 və 243 hələ AI-yə getmir: mətnlərində filtrin tutduğu başqa ifadələr var.

## Brauzer sınağının tapıntıları (17.12.2026)

| Problem | Necə təkrarlanır | Ciddilik | Vəziyyət |
|---|---|---|---|
| WhatsApp-da "Menyu" əmri işləmir | Salamlama “Menyu” yazmağı deyir, amma yalnız `menu` tanınırdı | Orta | Düzəldilib, test var. Brauzerdə təkrar yoxlanmayıb |
| Dəqiqləşdirmənin qəbul variantı cavab vermir | FAQ-031 `mvp` rejimində köhnəlib | Orta | Düzəldilib: FAQ-031 göstərilmirsə, həmin sətirdə aktual qəbul məlumatının olmadığı yazılır və elanlar linki verilir. Hər iki hal testlə yoxlanır |
| Dəqiqləşdirmə əvvəlki mövzunu nəzərə almır, keçmiş zamanı da tutur | Qiyabidən sonra "Bəs necə müraciət edim?"; "Müraciət etdim" | Orta | Düzəldilib: qiyabi (FAQ-102/131) → FAQ-082, qəbul → FAQ-031, başqa mövzuda dəqiqləşdirmə qalır. Yalnız "edim", "edə bilərəm", "etmək olar/istəyirəm", "olunur", "edilir" tutulur |
| en/ru dilində cavabsız sual şəxsi məlumat xəbərdarlığı alır | "How long is the study?", "Сколько лет учиться?" | Aşağı | Düzəldilib: "təsdiqlənmiş cavab tapılmadı" mətni; `private` xəbərdarlığı qalır; `clarify` sualı dəqiqləşdirməyi xahiş edir |
| Simulyatorun sürətli düymələri sabitdir | [admin.js:512](public/admin.js#L512): FAQ-001 arxivlənəndə "Akademiya haqqında" düyməsi "tapa bilmədim" verir | Aşağı | İstifadəçinin qərarı ilə toxunulmayıb |
| Ehtiyat nüsxə mesajı yeri səhv deyir | `POLIS_DATA_DIR` olanda da "Layihə qovluğunda yaradıldı" yazılırdı | Aşağı | Düzəldilib: "Data qovluğunda yaradıldı" |
| Brauzer konsolunda `favicon.ico` 404 | Çat səhifəsini açmaq | Aşağı | İstifadəçinin qərarı ilə toxunulmayıb |

Qeyd: `POLIS_DATA_DIR` boş qovluğu göstərəndə baza JSON-dan yox, layihədəki `faq-local.sqlite`-dan (yalnız oxuma, `VACUUM INTO`) köçürülür. Sınaq bazası real bazanın surəti idi; real baza dəyişməyib.

## Qeydlər

- Unit faylları real Linux serverində işə salınmayıb. Yalnız göstərdikləri faylların mövcudluğu test olunub.
- Release skripti `.env` olmayan müvəqqəti surətdə işlədilib: paket yığıldı, server açıldı, `/healthz` və `/readyz` 200 qaytardı. Məxfi dəyər yoxlaması yalnız saxta dəyərlə sınanıb.
- 13 dekabr hesabatına görə `.env`-də Gemini icazəsi açıq idi. `START.bat --with-env` ödənişli çağırış edə bilər. `.env` oxunmayıb.
