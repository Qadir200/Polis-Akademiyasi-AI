# PROJECT_STATE

Son yenilənmə: 16.12.2026, Mərhələ 16.2 (tamamlanıb)

## Cari vəziyyət

| Fakt | Dəyər | Mənbə |
|---|---|---|
| Versiya | DEMO-V1.0, 15.12.2026; yalnız lokal rəhbərlik demosu | `VERSION` |
| Tam test | 182 keçdi, 0 uğursuz, 0 buraxıldı (16.1-dən sonra 166) | Test: `npm test`, 16.12.2026, `.env` yüklənmədən |
| FAQ | 245: 223 `published`, 18 `needs_review`, 4 `archived` | Baza surətinə sorğu, 16.12.2026 |
| Etibarlılıq | 205 `verified`, 22 `partially_verified`, 18 `unverified` | Eyni sorğu |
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
| 17: server, domen, 24/7 | Başlanmayıb | İstifadəçinin yol xəritəsi |
| 18: FAQ məzmununun yenilənməsi | Başlanmayıb | İstifadəçinin yol xəritəsi |
| 19: Production V1.0 | Başlanmayıb | İstifadəçinin yol xəritəsi |

## Blocker-lər

| Blocker | Mənbə |
|---|---|
| Meta hesabı, nömrə təsdiqi, açıq HTTPS ünvanı və razılıqlı test nömrəsi lazımdır | İstifadəçinin məlumatı |
| 18 `needs_review` qeydi məzmun təsdiqi gözləyir | Baza |
| Grounded cavabların mənasını insan yoxlamalıdır: validator rəqəm və linkləri tutur, dəyişmiş mənanı tutmur | Kod: `src/grounded-answer.mjs` |
| Real mesaj, ödənişli API və deployment üçün administrator razılığı lazımdır | İş qaydası: `CLAUDE.md` |

## Qeydlər

- Testlər layihənin kökündə `faq-restored-*.sqlite-shm/-wal` faylları qoyur. Hazırda 16 belə fayl var və silinməyib.
- Unit faylları real Linux serverində işə salınmayıb. Yalnız göstərdikləri faylların mövcudluğu test olunub.
- Release skripti `.env` olmayan müvəqqəti surətdə işlədilib: paket yığıldı, server açıldı, `/healthz` və `/readyz` 200 qaytardı. Məxfi dəyər yoxlaması yalnız saxta dəyərlə sınanıb.
- Təklif (tətbiq olunmayıb): `model-config.json`-da mini modellərin `maxOutputTokens` dəyərini 400 etmək. Grounded hazırda yalnız əsas modeli işlədir.
- 13 dekabr hesabatına görə `.env`-də Gemini icazəsi açıq idi. `START.bat --with-env` ödənişli çağırış edə bilər. `.env` oxunmayıb.
