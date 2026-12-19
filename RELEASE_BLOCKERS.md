# Production üçün qalan şərtlər

Kod tərəfi MVP-1.5.3 ilə hazırdır. Aşağıdakılar təşkilatdan və xarici xidmətlərdən asılıdır. Vəziyyət: 19.12.2026.

## Kimdən nə lazımdır

| № | Kimdən | Nə lazımdır | Nəyi gözlədir |
|---|---|---|---|
| 1 | Rəhbərlik | İctimai istifadə, məlumatların emalı və WhatsApp üçün yazılı icazə | Hamısını |
| 2 | Rəhbərlik | Server, Gemini və Meta üçün büdcə, aylıq AI limiti | Server, AI |
| 3 | Akademiya (məzmun məsulu) | FAQ-ların yoxlanması və yazılı təsdiqi. Prioritet: cari qəbul dövrünə aid olanlar | İctimai istifadə |
| 4 | Akademiya | FAQ-131: qiyabi qəbul yalnız polis əməkdaşları üçündürmü? | Qiyabi sualının cavabı |
| 5 | FAQ redaktoru | Aşağıdakı gözləyən düzəlişlər | Təkrarlanan suallara cavab |
| 6 | İT | Linux server, domen/DNS, firewall, SSH girişi ([DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)) | 24/7 iş, webhook |
| 7 | İT | Uzaq nüsxə yaddaşı, nasazlıq bildirişi kanalı, bir bərpa sınağı | İctimai istifadə |
| 8 | Meta hesabının məsulu | Təşkilat adına Meta hesabı, nömrə, daimi açar ([WHATSAPP_ACTIVATION_GUIDE.md](WHATSAPP_ACTIVATION_GUIDE.md)) | Real WhatsApp |
| 9 | Sınaq iştirakçısı | Yazılı razılıq və telefon nömrəsi | Canlı WhatsApp sınağı |
| 10 | Administrator | Yarımçıq AI yoxlaması üçün ən çox 6 ödənişli çağırışa icazə | AI rejiminin qəbulu |

## Gözləyən FAQ düzəlişləri

Admin paneldə edilir. Səbəb: eyni alternativ sual iki FAQ-dadır və sistem cavab seçə bilmir.

| FAQ | Alternativ sual | Nə etməli | Təsdiq |
|---|---|---|---|
| 136, 145 | Redaktə olunub | Yoxlayıb təsdiqləmək | Bəli |
| 244 | Sənəd qəbulu nə vaxt başlayır? | Silmək | Bəli |
| 126 | Kursantlar harada yaşayır? | Silmək | Bəli |
| 084 | Hansı fənlərdən imtahan verilir? | "DİO əməkdaşları hansı fənlərdən imtahan verir?" ilə əvəz etmək | Bəli |
| 095 | Hansı fənlərdən imtahan verilir? | "Doktoranturada hansı fənlərdən imtahan verilir?" ilə əvəz etmək | Bəli |
| 119 | Daxili intizam qaydalarını kim təsdiqləyir? | Silmək | **Xeyr**, qeyd hazırda gizlidir |
| 140 | İxtisasartırma fakültəsi nə edir? | Silmək | Bəli |

## Məlum risklər

- **Gemini sabit deyil.** 16.12.2026 sınağında 10 çağırışdan 6-sı xəta verdi (503 və ya vaxt bitməsi). Belə halda istifadəçi 11 saniyəyədək gözləyir. Server xətasında 3-cü cəhd də edilir. Ardıcıl 6 xətadan sonra AI 1 dəqiqə çağırılmır və cavab dərhal verilir. AI-nin uyğun FAQ seçməli olduğu suallarda yaxın FAQ sualları təklif olunur, yaxını yoxdursa, istifadəçidən bir az sonra yenidən yazması xahiş olunur.
- **AI cavabının mənasını insan yoxlamalıdır.** Sistem səhv rəqəm və linki tutur, dəyişmiş mənanı tutmur.
- **Deploy faylları real Linux serverində işə salınmayıb.** İlk quraşdırma sınaq serverində olmalıdır.
- **Hər il 1 sentyabrda** tədris ili dəyişir: `config/content-policy.json` və qəbul FAQ-ları yenilənməlidir.
