# Proqramçı təlimatı

Əvvəl [ARCHITECTURE.md](ARCHITECTURE.md) oxuyun. Node.js 22.13+, ES modulları; yığma mərhələsi və linter yoxdur. Yeganə npm asılılığı `openai`-dir.

## Əmrlər

```powershell
npm ci --ignore-scripts
npm start                          # START-MVP.bat ilə eynidir: MVP rejimi, .env ilə, AI işləyir (Windows)
npm run demo                       # demo rejimi, .env yüklənmir, AI yoxdur
npm test                           # bütün testlər
node --test tests/mvp1_0.test.mjs  # bir fayl
node src/faq-admin.mjs stats       # FAQ sayları
```

- `POLIS_FAQ_STORE=memory` serveri müvəqqəti baza ilə açır. Sınaq üçün bunu istifadə edin.
- Testlər real API çağırışı etmir: saxta provayder və `openFaqStore({ memory: true })` istifadə olunur. `tests/` qovluğu portativ paketə daxil deyil.

## Dəyişməz qaydalar

- Cavab yalnız təsdiqlənmiş FAQ-dan gəlir. AI xətası lokal cavaba qayıtmalıdır.
- İstifadəçi mətni əvvəlcə `blockedInput`-dan keçir. Sual mətni saxlanmır və loglanmır.
- AI-yə söhbət ID-si və WhatsApp identifikatoru göndərilmir. Yalnız `grounded` və `chat` rejimləri `maskQuestion`-dan keçmiş sualı göndərir. `chat`-da FAQ tapılmasa da sual gedir.
- Növbədə `uncertain` göndəriş təkrarlanmır.
- İstifadəçiyə görünən mətn Azərbaycan dilindədir, MVP rejimində "Demo" sözü işlənmir.
- `.env`, baza faylları, `exports/` və `release-artifacts/` Git-ə düşmür.

## Tez-tez edilən işlər

| İş | Harada |
|---|---|
| Model, qiymət, token limiti | `config/model-config.json`. Dəyişiklikdən əvvəl rəsmi qiyməti və strukturlu cavab dəstəyini yoxlayın |
| Yeni tədris ili | `config/content-policy.json`: `academicYear`, son tarixlər, FAQ siyahıları |
| Rəsmi telefon və e-poçt | `config/content-policy.json`: `officialContacts`. Siyahıda olmayan nömrəsi olan FAQ AI-yə getmir |
| Axtarış sinonimi və yönləndirmə | `src/answer-provider.mjs`: `synonyms`, `aliases` |
| AI göstərişi və cavab yoxlaması | `src/grounded-answer.mjs` |
| Yeni `public/` faylı | `server.mjs`-də `assets` və `deployment-integrity.mjs`-də `runtimeFiles` |
| Yeni `src/` faylı | `deployment-integrity.mjs`-də `runtimeFiles` |
| Baza sxemi | `src/faq-store.mjs`. Miqrasiya mexanizmi yoxdur: əvvəl backup, köhnə baza ilə test |

CSP `default-src 'self'`-dir: səhifədə daxili skript, daxili stil və CDN işləmir.

## Portativ paket

```powershell
node scripts/build-demo-release.mjs <yeni-qovluq> <faq-backup-*.sqlite>
```

Skript bazanın surətindən admin hesablarını, tarixçəni və statistikanı silir, AI və WhatsApp-ı söndürür, `PACKAGE_MANIFEST.sha256` yazır. `release-artifacts/` qovluğuna yazmır. Skript layihədə `.env` varsa, içindəki dəyərlərin paketə düşmədiyini yoxlamaq üçün onu oxuyur. Bunu istəmirsinizsə, `.env` olmayan surətdən işlədin.
