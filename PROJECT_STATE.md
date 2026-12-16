# PROJECT_STATE

Son yenilənmə: 16.12.2026, Mərhələ 16.5 (tamamlanıb)

## Cari vəziyyət

| Fakt | Dəyər | Mənbə |
|---|---|---|
| Versiya | MVP-0.1.0 (hazırlıqda). FROZEN Demo V1.0 ayrıca qalır | `VERSION` |
| Tam test | 211 keçdi, 0 uğursuz, 0 buraxıldı (16.5-dən əvvəl 203) | Test: `npm test`, 16.12.2026, `.env` yüklənmədən |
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
| 17: server, domen, 24/7 | Başlanmayıb | İstifadəçinin yol xəritəsi |
| 18: FAQ məzmununun yenilənməsi | Başlanmayıb | İstifadəçinin yol xəritəsi |
| 19: Production V1.0 | Başlanmayıb | İstifadəçinin yol xəritəsi |

## Blocker-lər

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

Admin paneldə istifadəçi edir: FAQ-136 və FAQ-145-i təsdiqləmək; təkrarlanan alternativ sualları FAQ-244, 126, 084, 095, 119 və 140-da düzəltmək ("ziddiyyət" cavabı yaradırlar).

Kor sınaqdan qalan axtarış boşluqları (düzəldilməyib): "rektor" sözü rəislə əlaqələnmir; telefon nömrəsi olan FAQ-lar (məsələn, FAQ-224) AI-a namizəd ola bilmir; "Rusca bölmə var?" FAQ-112-ni tapmır.

## Qeydlər

- Unit faylları real Linux serverində işə salınmayıb. Yalnız göstərdikləri faylların mövcudluğu test olunub.
- Release skripti `.env` olmayan müvəqqəti surətdə işlədilib: paket yığıldı, server açıldı, `/healthz` və `/readyz` 200 qaytardı. Məxfi dəyər yoxlaması yalnız saxta dəyərlə sınanıb.
- 13 dekabr hesabatına görə `.env`-də Gemini icazəsi açıq idi. `START.bat --with-env` ödənişli çağırış edə bilər. `.env` oxunmayıb.
