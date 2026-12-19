# Polis Akademiyası AI köməkçisi (MVP-1.5.3)

Polis Akademiyası üçün Azərbaycan dilli məlumat köməkçisi: veb çat, admin panel və WhatsApp Cloud API botu. Bütün cavablar təsdiqlənmiş FAQ bazasından gəlir. Məlumat tapılmayanda sistem fakt uydurmur, rəsmi mənbəyə və əlaqə nömrəsinə yönləndirir.

**Vəziyyət:** lokal MVP hazırdır. Real WhatsApp və ictimai server aktiv deyil. Qalan şərtlər: [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md).

## Tez başlanğıc (Windows)

Lazımdır: Node.js 22.13+ və müasir brauzer. Excel idxal/ixracı üçün PATH-də `python` olmalıdır.

1. `node_modules` qovluğu yoxdursa: `npm ci --ignore-scripts`
2. Admin hesabı yaradın (şifrə 12–128 simvol, ekranda görünmür):

   ```powershell
   powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\CREATE_ADMIN.ps1 -Username admin-adi
   ```
3. Serveri açın:

| Fayl | Rejim | Ünvan |
|---|---|---|
| `START-MVP.bat` | MVP, `.env` yüklənir | `http://127.0.0.1:49213/`, admin `/admin/` |
| `START.bat` | Demo, `.env` yüklənmir | `http://127.0.0.1:8765/`, admin `/admin/` |
| `START-WIFI.bat` | MVP, `.env` yüklənir, çat eyni Wi-Fi-dakı telefonlara da açılır | Telefonda `http://<Wi-Fi IP>:49214/`, admin yalnız bu kompüterdə `http://127.0.0.1:49213/admin/` |

VS Code və ya PowerShell terminalında `npm start` yazmaq `START-MVP.bat`-ı açır, `npm run demo` isə demo rejimini.

`START-MVP.bat` admin paneli brauzerdə açır. Port məşğuldursa, xəbərdarlıq edib dayanır. Serveri dayandırmaq üçün pəncərədə Ctrl+C basın.

### Telefondan sınaq (Wi-Fi)

`START-WIFI.bat` aktiv Wi-Fi-ın şəxsi ünvanını tapır və telefonda yazılacaq ünvanı göstərir. Wi-Fi-da yalnız çat açılır; admin panel, simulyator və webhook orada 404 verir. Bir cihazdan dəqiqədə 30 sorğu qəbul olunur.

- Yalnız etibarlı (ev, ofis) Wi-Fi-da istifadə edin. Əlaqə şifrələnmir (HTTP).
- AI aktivdirsə, telefon sualları da kompüter sahibinin Gemini limitindən gedir.
- Kompüter və server açıq qalmalıdır.
- Windows Firewall Node.js üçün şəxsi şəbəkədə girişi soruşa bilər; bunu siz özünüz qərar verirsiniz.

> **Xərc:** `.env`-də API açarı və icazə varsa, admin paneldə də AI aktivdirsə, suallar ödənişli çağırış yarada bilər.

## İki ayrı seçim

| Seçim | Dəyər | Nə edir |
|---|---|---|
| Məzmun (`POLIS_CONTENT_MODE`) | `demo` (standart) | Cari qəbul dövrünün və tam təsdiqlənməmiş məlumatların mətnini göstərmir |
| | `mvp` | Təsdiqlənmiş və aktual məlumatı göstərir, təsdiqlənməmişin yalnız rəsmi mənbəsini verir |
| Cavab rejimi (admin panel) | Hazır FAQ mətni | FAQ mətni olduğu kimi verilir, AI yalnız sıralayır |
| | AI cavabı (FAQ əsasında) | AI uyğun FAQ-lardan cavab yazır, sistem onu yoxlayır |
| | Söhbət | AI salamlaşma daxil, adi mesajlara da cavab yazır. Faktlar yalnız FAQ-dandır |

## Məxfilik

- Sual mətni, IP və telefon nömrəsi statistikaya yazılmır. Statistika yalnız saylardan ibarətdir.
- FİN, sənəd nömrəsi və telefon olan suallar cavablandırılmır və AI-yə getmir.
- "AI cavabı" və "Söhbət" rejimlərində sualın rəqəm və əlaqə məlumatı gizlədilmiş mətni AI provayderinə göndərilir. WhatsApp identifikatorları heç vaxt göndərilmir.

## Sənədlər

| Sənəd | Kim üçün |
|---|---|
| [ADMIN_GUIDE.md](ADMIN_GUIDE.md) | Admin panelin istifadəçisi |
| [ARCHITECTURE.md](ARCHITECTURE.md), [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md) | Proqramçı |
| [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) | Server administratoru |
| [WHATSAPP_ACTIVATION_GUIDE.md](WHATSAPP_ACTIVATION_GUIDE.md) | Meta hesabına cavabdeh şəxs və server administratoru |
| [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md) | Rəhbərlik və layihə məsulu |
| [CHANGELOG.md](CHANGELOG.md) | Hamı |
