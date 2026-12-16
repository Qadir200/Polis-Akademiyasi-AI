# Arxitektura

Tək Node.js prosesi yalnız `127.0.0.1`-də dinləyir. Veb çat, admin panel və WhatsApp webhook-u eyni serverdən işləyir. Serverdə Caddy internetə yalnız `/webhooks/whatsapp` və `/healthz` yollarını açır.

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
- Hər cəhd üçün 10 saniyə, ən çoxu 2 cəhd.

## Modullar (`src/`)

| Modul | Vəzifə |
|---|---|
| `server.mjs` | HTTP, icazəli fayllar, Host/Origin yoxlaması |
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
| `POST /api/answer`, `GET /api/topics` | Lokal |
| `/api/admin/*` | Lokal, admin girişi |
| `GET/POST /webhooks/whatsapp` | İnternet, imza yoxlanır |
| `/healthz` | İnternet |
| `/readyz` | Lokal |
