# Administrator təlimatı

## Giriş

Hesab yaratmaq (şifrə 12–128 simvol, iki dəfə soruşulur):

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\CREATE_ADMIN.ps1 -Username admin-adi
```

İstifadəçi adı 3–40 kiçik latın hərfi, rəqəm və ya `._-` olur. Panel: `http://127.0.0.1:49213/admin/`. Sessiya 1 saat çəkir, server yenidən başlayanda bağlanır. Panel internetə açılmır; serverdə SSH tuneli ilə açılır ([DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)). Şifrəni paneldə dəyişmək mümkün deyil.

## FAQ ilə iş

1. "FAQ sualları" bölməsində qeydi açın və ya "Yeni sual əlavə etmək" seçin.
2. Mətni, rəsmi mənbəni və aktuallıq növünü doldurun. Mənbə `https://` ilə `pa.edu.az`, `mia.gov.az`, `dim.gov.az` və ya `e-qanun.az` saytında olmalıdır.
3. Saxlayın. **Hər redaktə qeydi təsdiqdən çıxarır və o, istifadəçiyə görünmür.**
4. "Təsdiq gözləyən məlumatlar" bölməsində yoxlayıb təsdiq edin.

Bilmək lazımdır:
- Eyni alternativ sualı iki FAQ-da yazmayın. Belə halda sistem cavab verə bilmir.
- FAQ silinmir, arxivlənir.
- "Başqa dəyişiklik olub" xətası çıxsa, siyahını yeniləyib təkrar edin.
- Excel idxalı yalnız yeni qeydlər üçündür, mövcud ID-ləri qəbul etmir.

## Məzmun rejimi

Serverin necə açıldığından asılıdır, paneldən dəyişmir.

| Rejim | Açılış | Nə görünür |
|---|---|---|
| `demo` | `START.bat` | Cari qəbul dövrünə aid və tam təsdiqlənməmiş məlumat göstərilmir |
| `mvp` | `START-MVP.bat`, `START-WIFI.bat` | Təsdiqlənmiş, aktual məlumat görünür. Qalanları üçün rəsmi mənbə linki və əlaqə verilir |

Təsdiqlənmiş FAQ görünmürsə, aktuallıq tarixlərini və yoxlama tarixini (365 gündən köhnə olmamalıdır) yoxlayın.

## Telefondan sınaq (Wi-Fi)

`START-WIFI.bat` çatı eyni Wi-Fi-dakı telefonlara açır (`http://<Wi-Fi IP>:49214/`, ünvan pəncərədə görünür). Admin panel yalnız bu kompüterdə açılır. Wi-Fi ünvanı tapılmasa və ya 49213/49214 portu məşğuldursa, fayl xəbərdarlıq edib dayanır və işləyən serverə toxunmur.

- Yalnız etibarlı Wi-Fi-da işlədin: əlaqə şifrələnmir.
- AI aktivdirsə, telefon sualları sahibin Gemini limitindən gedir (gündəlik/aylıq limitlər eynidir).
- Kompüter açıq qalmalıdır. Firewall icazəsini siz özünüz verirsiniz.

## AI parametrləri ("Sistem parametrləri")

| Sahə | Məna |
|---|---|
| AI aktivdir | Söndürüləndə bütün cavablar lokal FAQ-dan gəlir, xərc yaranmır |
| Cavab rejimi | "Hazır FAQ mətni", "AI cavabı (FAQ əsasında)" və ya "Söhbət (AI hər mesaja cavab verir)". Söhbətdə demək olar ki, hər mesaj ödənişli çağırışdır və cavab bir neçə saniyə çəkir |
| Gündəlik / aylıq limit | USD ilə. Limit dolanda AI dayanır, lokal cavablar davam edir |
| API bağlantısı | İcazə və açar serverdəki `.env`-dədir, paneldən verilmir |

Ödənişli AI-ni yalnız səlahiyyətli administratorun razılığı ilə aktiv edin.

Sayğaclar:

| Sayğac | Məna |
|---|---|
| Qəbul edilən | AI cavabı yoxlamadan keçib |
| Söhbət: ümumi cavab / məlumat yoxdur | Salamlaşma kimi mesajlar / AI-nin bazada cavab olmadığını dediyi suallar |
| Rədd edilən və səbəbləri | Cavab FAQ-a uyğun gəlməyib və ya provayder xəta verib |
| Namizəd seçimi: seçildi / uyğun yox | Lokal axtarış əmin olmayanda AI uyğun FAQ tapıb / tapmayıb |
| Cavab / vaxtı bitən cəhd | Provayderin sabitliyi. İkinci rəqəm artırsa, Gemini yavaşdır |

"Simulyator daxil" yazılan sayğaclar simulyator mesajlarını da sayır, "Çat və WhatsApp" yazılanlar saymır.

**AI cavablarını vaxtaşırı oxuyun.** Sistem səhv rəqəm və linki tutur, dəyişmiş mənanı tutmur. Problem olsa, cavab rejimini "Hazır FAQ mətni"nə qaytarın və ya AI-ni söndürün; bu, dərhal işləyir.

## WhatsApp bölməsi

- Simulyator real mesaj göndərmir. AI aktiv və "AI cavabı" və ya "Söhbət" seçilidirsə, simulyator ödənişli çağırış edir. Limit dəqiqədə 6 mesajdır.
- "Real Meta Cloud API" seçimi yalnız [WHATSAPP_ACTIVATION_GUIDE.md](WHATSAPP_ACTIVATION_GUIDE.md) addımlarından sonra işləyir.

## Ehtiyat nüsxə

Böyük dəyişiklikdən əvvəl paneldə ehtiyat nüsxə yaradın. Fayl admin hesablarının məlumatını daşıyır, məxfi saxlayın. Bərpa qaydası: [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).
