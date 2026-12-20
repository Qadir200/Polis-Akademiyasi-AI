# Arxitektura

Tək Node.js prosesi `127.0.0.1`-də dinləyir. `POLIS_LAN_HOST` verilərsə (yalnız şəxsi IPv4), ikinci dinləyici həmin Wi-Fi ünvanında yalnız çatı açır (`lan-access.mjs`). Veb çat, admin panel və WhatsApp webhook-u eyni serverdən işləyir. Serverdə Caddy internetə yalnız `/webhooks/whatsapp` və `/healthz` yollarını açır.

```mermaid
flowchart LR
  Web[Veb çat] --> S[server.mjs]
  Admin[Admin panel] --> S
  Meta[Meta WhatsApp] --> Caddy --> S
  S --> WA[whatsapp-service] --> Q[(Şifrəli növbə)]
  S --> H[hybrid-ai]
  WA --> H
  H --> R[rag-service] --> L[answer-provider]
  L --> DB[(SQLite FAQ)]
  H -->|icazə və limit varsa| AI[Gemini / OpenAI]
```

## Sualın yolu

1. `answer-provider.mjs` mətni normallaşdırır, şəxsi və məhdud məlumatı bloklayır, sonra dəqiq, alternativ və oxşar uyğunluq axtarır.
2. `rag-service.mjs` çoxhissəli sualı bölür və FAQ qeydlərini toplayır.
3. `hybrid-ai.mjs` AI-nin çağırılıb-çağırılmayacağına qərar verir, büdcəni yoxlayır, xətada lokal cavaba qayıdır.
4. Cavab qaytarılır, yalnız anonim saylar yazılır.

AI yalnız bu şərtlər birlikdə ödənəndə çağırılır: admin paneldə AI aktivdir, `.env`-də `POLIS_<PROVAYDER>_AUTHORIZED=1` və açar var, gündəlik və aylıq limit dolmayıb, uyğun FAQ tapılıb.

### "AI cavabı" (`grounded`) rejimi

- AI gizlədilmiş sualı və uyğun FAQ qeydlərini alır; cavabla birlikdə istifadə etdiyi FAQ ID-lərini qaytarır.
- Lokal axtarış əmin deyilsə, AI-yə ən çoxu 4 namizəd FAQ təklif olunur.
- Yoxlayıcı FAQ-da olmayan rəqəm, tarix, link, telefon və ID-ni, həmçinin buraxılmış şərt sözünü ("yalnız", "istisna") tutub cavabı rədd edir. **Dəyişmiş mənanı tutmur**, ona görə cavabları insan nəzərdən keçirməlidir.
- Hər cəhd üçün 10 saniyə, ən çoxu 2 cəhd. Provayder server xətası (5xx) versə və 8 saniyə keçməyibsə, 3-cü cəhd edilir. Ardıcıl 6 xətadan sonra 1 dəqiqə fasilə olur.
- Limit xətası (429) fasilə yaratmır: provayderin dediyi qədər (deyilməyibsə 5 saniyə) gözlənilir. Eyni anda ən çox 2 çağırış gedir, qalanları növbə gözləyir. Bir sual bunlara görə cəmi ən çox 15 saniyə gözləyir, sonra ehtiyat cavab alır.

### "Söhbət" (`chat`) rejimi

`grounded` ilə eyni yoldur, fərqləri:

- Dəqiq FAQ sualları və heç bir FAQ-ya uyğun gəlməyən mesajlar da AI-yə gedir. Şəxsi, məhdud, köhnəlmiş və gizli məzmun əvvəlki kimi lokal cavablanır.
- Mesaj FAQ sualının eynisi, salamlaşma və ya davam sualı deyilsə, əvvəlcə ayrıca çağırışla AI göstərilə bilən bütün FAQ suallarının siyahısından (nömrə və sual, cavab mətni yox) ən çoxu 5-ni seçir. Siyahı 20000 limitinə sığmasa, sözcə ən uzaq suallar çıxarılır. Lokal axtarış əmindirsə, bu addım buraxılır və AI dərhal cavab yazır; həmin FAQ-ı uyğun saymasa, seçim sonra edilir. Seçim bir dəfə təkrarlanır, yenə alınmasa, lokal namizədlər işləyir. Sayğaclar: `CHOICE_MADE`, `CHOICE_NONE`, `CHOICE_FAILED`.
- `answer-provider.mjs`-dəki sabit FAQ nömrələri yalnız FAQ-ın sualı `data/FAQ_MASTER.json`-dakı ilə eyni qalanda işləyir.
- AI `kind` seçir: `faq` (qeydlərə əsasən, `checkGrounded` yoxlayır), `talk` (ümumi söhbət) və ya `unknown` (bazada cavab yoxdur). `checkChat` son ikisində rəqəm, link və Akademiya haqqında əsassız iddianı rədd edir. Bu, söz əsaslı yoxlamadır, mənanı tam tutmur.
- Buraxılmış tədris ilini sistem cavaba əlavə edir. Rədd edilən cavab bir dəfə təkrarlanır.
- Simulyatorda və real WhatsApp-da "salam" da AI-yə gedir; AI alınmasa, mövzu menyusu açılır.
- AI alınmasa, dəqiq FAQ, yaxın suallar və ya "bir az sonra" mesajı göstərilir.

## Modullar (`src/`)

| Modul | Vəzifə |
|---|---|
| `server.mjs` | HTTP, icazəli fayllar, Host/Origin yoxlaması |
| `lan-access.mjs` | Wi-Fi dinləyicisi: şəxsi ünvan yoxlaması, yalnız çat yolları, dəqiq Host/Origin, IP üzrə dəqiqəlik limit (IP yalnız yaddaşda) |
| `answer-provider.mjs`, `rag-service.mjs` | Lokal axtarış və sübut toplama |
| `hybrid-ai.mjs`, `grounded-answer.mjs` | AI qərarı, göstəriş və cavab yoxlaması |
| `gemini-provider.mjs`, `openai-provider.mjs` | Provayder adapterləri |
| `faq-store.mjs`, `faq-repository.mjs`, `faq-db-paths.mjs` | SQLite, nəşr qaydaları, fayl yolları |
| `admin-api.mjs`, `admin-auth.mjs` | Admin yolları, scrypt şifrə, 1 saatlıq sessiya |
| `whatsapp-service.mjs`, `whatsapp-queue-store.mjs`, `whatsapp-transport.mjs`, `whatsapp-menu.mjs` | Webhook, növbə, göndərmə, menyular |
| `backup-operations.mjs`, `faq-restore.mjs` | Ehtiyat nüsxə və bərpa |
| `production-config.mjs`, `deployment-integrity.mjs`, `operations-check.mjs` | Server yoxlamaları |

Digər qovluqlar: `public/` (interfeys), `config/` (modellər və məzmun siyasəti), `data/` (ilkin FAQ), `deploy/` (systemd), `scripts/`, `tests/`.

## Verilənlər bazası

- `faq-local.sqlite` əsas mənbədir. `data/FAQ_MASTER.json` yalnız boş bazanı doldurur.
- Yer: layihə qovluğu, serverdə isə `POLIS_DATA_DIR` (`/var/lib/polis-ai`).
- Hər FAQ dəyişikliyi reviziyanı artırır və AI keşini etibarsız edir.

## WhatsApp axını

1. Webhook HMAC imzasını, biznes hesabı ID-sini və nömrə ID-sini yoxlayır.
2. Mesaj AES-256-GCM ilə şifrələnib növbəyə yazılır, yalnız sonra Meta-ya `200` qaytarılır.
3. Cavab göndəriləndən sonra şifrəli mətn silinir. Nəticəsi bəlli olmayan göndəriş `uncertain` sayılır və dublikat olmasın deyə təkrarlanmır.
4. Simulyator və `demo` rejimi Meta-ya heç nə göndərmir.

## HTTP yolları

| Yol | Giriş |
|---|---|
| `POST /api/answer`, `GET /api/topics` | Lokal; `POLIS_LAN_HOST` ilə həm də Wi-Fi (çat səhifəsi və faylları ilə) |
| `/api/admin/*` | Lokal, admin girişi |
| `GET/POST /webhooks/whatsapp` | İnternet, imza yoxlanır |
| `/healthz` | İnternet |
| `/readyz` | Lokal |
