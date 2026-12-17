# Serverə quraşdırma (Linux VPS)

Server administratoru üçündür. Addımlar real serverdə hələ sınanmayıb: ilk quraşdırmanı sınaq serverində edin. Əmrlər Ubuntu/Debian üçün, `root` adından yazılıb.

**Başlamazdan əvvəl:** təşkilatın deployment icazəsi, domen (nümunə: `bot.example.az`) və SSH girişi lazımdır.

## 1. Server

- Node.js 22.13+ (`/usr/bin/node`), Caddy 2, `unzip`, `rclone`. Excel üçün `python-is-python3`.
- Domenin DNS qeydi serverin IP-sinə yönəlməlidir.
- Firewall: 80 və 443 hamıya, SSH yalnız səlahiyyətli ünvanlara açıqdır. **49213 portunu açmayın.**

```bash
/usr/bin/node --version      # v22.13 və ya yuxarı
useradd --system --home-dir /var/lib/polis-ai --shell /usr/sbin/nologin polis-ai
install -d -o polis-ai -g polis-ai -m 700 /var/lib/polis-ai
install -d -o root -g polis-ai -m 750 /etc/polis-ai
```

## 2. Kod

Portativ ZIP-i serverə köçürün. ZIP-in içində `Polis-Akademiyasi-AI-MVP-1.5.0` qovluğu var.

```bash
unzip Polis-Akademiyasi-AI-MVP-1.5.0.zip -d /opt
mv /opt/Polis-Akademiyasi-AI-MVP-1.5.0 /opt/polis-akademiyasi-ai
cd /opt/polis-akademiyasi-ai
sha256sum -c PACKAGE_MANIFEST.sha256 --quiet && echo OK
chown -R root:root . && chmod -R u=rwX,go=rX .
```

## 3. Baza

Bazanı açıq şəkildə köçürün. Köçürülməsə, server ilkin JSON-dan başlaya bilər və admin paneldə edilmiş FAQ düzəlişləri itər.

```bash
install -o polis-ai -g polis-ai -m 600 faq-local.sqlite /var/lib/polis-ai/faq-local.sqlite
rm faq-local.sqlite
```

Paketin bazasında admin hesabı yoxdur, AI və WhatsApp söndürülüb.

## 4. `.env`

```bash
install -o root -g root -m 600 deploy/app.env.example .env
nano .env
```

- `POLIS_CONTENT_MODE=mvp` nümunədə hazırdır. Bu sətir olmasa, server açılmır.
- AI üçün administrator razılığından sonra `POLIS_GEMINI_AUTHORIZED=1` və `GEMINI_API_KEY`.
- WhatsApp dəyişənlərinə hələ toxunmayın.

## 5. Admin hesabı

```bash
read -rsp 'Şifrə (12-128 simvol): ' P; echo
printf '%s' "$P" | node -e 'process.stdout.write(JSON.stringify(require("fs").readFileSync(0,"utf8")))' \
  | sudo -u polis-ai env POLIS_DATA_DIR=/var/lib/polis-ai node src/admin-account.mjs admin-adi
unset P
```

## 6. Servis

```bash
node src/deployment-integrity.mjs create /etc/polis-ai/app-integrity.json
cp deploy/*.service deploy/*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now polis-ai
systemctl status polis-ai
curl -s http://127.0.0.1:49213/readyz
```

Bütövlük faylı proqram fayllarının dəyişmədiyini hər açılışda yoxlayır. Kod dəyişəndə onu yenidən yaradın.

Admin paneli öz kompüterinizdən açmaq üçün `ssh -L 49213:127.0.0.1:49213 istifadeci@server`, sonra brauzerdə `http://127.0.0.1:49213/admin/`. Öz kompüterinizdə lokal server həmin portda işləyirsə, əvvəl onu bağlayın.

Grounded AI üçün paneldə "Sistem parametrləri" bölməsində AI-ni aktiv edin, "AI cavabı (FAQ əsasında)" seçin və limitləri yazın. Serverdə əlavə ayar lazım deyil, yalnız xaricə HTTPS çıxışı olmalıdır.

## 7. HTTPS (Caddy)

```bash
install -m 640 deploy/caddy.env.example /etc/polis-ai/caddy.env
nano /etc/polis-ai/caddy.env                 # WHATSAPP_PUBLIC_HOST=real domen
install -m 644 Caddyfile.production.example /etc/caddy/Caddyfile
install -d /etc/systemd/system/caddy.service.d
cp deploy/caddy-whatsapp.conf /etc/systemd/system/caddy.service.d/polis.conf
( set -a; . /etc/polis-ai/caddy.env; caddy validate --config /etc/caddy/Caddyfile )
systemctl daemon-reload && systemctl restart caddy
```

Başqa kompüterdən yoxlayın. Sertifikatı Caddy özü alır və yeniləyir.

| Ünvan | Gözlənilən |
|---|---|
| `https://DOMEN/healthz` | 200 |
| `https://DOMEN/admin/`, `/readyz`, `/` | 404 |
| `http://DOMEN:49213` | Qoşulmur |

## 8. Ehtiyat nüsxə

```bash
install -m 600 deploy/backup.env.example /etc/polis-ai/backup.env
install -m 600 deploy/offsite.env.example /etc/polis-ai/offsite.env
( umask 077; openssl rand -hex 32 > /etc/polis-ai/backup.key )
chown polis-ai:polis-ai /etc/polis-ai/backup.key && chmod 400 /etc/polis-ai/backup.key
systemctl start polis-ai-backup && systemctl status polis-ai-backup
systemctl enable --now polis-ai-backup.timer polis-ai-backup-check.timer
```

`backup.key`-in surətini serverdən və uzaq yaddaşdan ayrı, təhlükəsiz yerdə saxlayın. Açar itsə, şifrəli nüsxələr açılmır.

Uzaq nüsxə üçün təşkilatın təsdiqlədiyi yaddaşı rclone-da qurun. Konfiqurasiyanı `/etc/polis-ai/rclone.conf` faylına (sahibi `polis-ai`, hüququ 400) yazın və `offsite.env`-ə `RCLONE_CONFIG=/etc/polis-ai/rclone.conf` əlavə edin. Servis bu fayla yaza bilmir, ona görə müddətsiz açarla işləyən yaddaş seçin. Sonra:

```bash
systemctl start polis-ai-offsite-backup && systemctl enable --now polis-ai-offsite-backup.timer
```

| Nə vaxt | Nə |
|---|---|
| Hər gün 02:30 | Lokal və şifrəli nüsxə |
| Hər gün 03:15 | Uzaq yaddaşa köçürmə |
| 6 saatdan bir | Nüsxənin yaşı və bütövlüyü |

Vaxtlar serverin saat qurşağı ilədir və 15 dəqiqəyədək gecikə bilər.

## 9. Monitorinq

```bash
systemctl enable --now polis-ai-monitor.timer
systemctl list-timers 'polis-ai*'
systemctl --failed
journalctl -u polis-ai --since today
```

Monitor 5 dəqiqədən bir serveri, boş yaddaşı (5%), diski (10%) və `uncertain` WhatsApp mesajlarını yoxlayır. Problem olanda servis "failed" olur, **amma heç kimə bildiriş göndərmir**. Bildiriş kanalını təşkilatın monitorinq sistemi ilə qurun və `https://DOMEN/healthz`-i kənardan izləyin.

## 10. Yeniləmə və geri qaytarma

Yeniləmə:

```bash
systemctl start polis-ai-backup              # əvvəlcə nüsxə
systemctl stop polis-ai polis-ai-monitor.timer
mv /opt/polis-akademiyasi-ai /opt/polis-akademiyasi-ai.prev
# 2-ci addımla yeni kodu qoyun. Paketdəki faq-local.sqlite-ı SİLİN, /var/lib-dəki bazaya toxunmayın.
cd /opt/polis-akademiyasi-ai && rm faq-local.sqlite
install -m 600 /opt/polis-akademiyasi-ai.prev/.env .env
rm /etc/polis-ai/app-integrity.json
node src/deployment-integrity.mjs create /etc/polis-ai/app-integrity.json
cp deploy/*.service deploy/*.timer /etc/systemd/system/ && systemctl daemon-reload
systemctl start polis-ai polis-ai-monitor.timer
```

Geri qaytarma:

```bash
systemctl stop polis-ai polis-ai-monitor.timer
mv /opt/polis-akademiyasi-ai /opt/polis-akademiyasi-ai.bad
mv /opt/polis-akademiyasi-ai.prev /opt/polis-akademiyasi-ai
cd /opt/polis-akademiyasi-ai
rm /etc/polis-ai/app-integrity.json
node src/deployment-integrity.mjs create /etc/polis-ai/app-integrity.json
cp deploy/*.service deploy/*.timer /etc/systemd/system/ && systemctl daemon-reload
systemctl start polis-ai polis-ai-monitor.timer
```

Bazanı nüsxədən bərpa etmək:

```bash
cd /opt/polis-akademiyasi-ai
ls /var/lib/polis-ai/faq-backup-*.sqlite
sudo -u polis-ai env POLIS_DATA_DIR=/var/lib/polis-ai node src/faq-restore.mjs FAQ-BACKUP-FAYLININ-ADI
# Çıxan faq-restored-... adını .env-ə yazın: POLIS_FAQ_RESTORE_FILE=faq-restored-....sqlite
systemctl restart polis-ai
```

- Köhnə baza yerində qalır. Bu sətir `.env`-də olduqca server bərpa olunmuş bazadan işləyir.
- Bərpadan sonra AI və WhatsApp söndürülür, paneldən yenidən aktiv edin.
- Gündəlik backup `.env`-i oxuduğu üçün bərpa olunmuş bazanı saxlayır.

Uzaq yaddaşdan gələn `.enc` faylını əvvəl açın (fayl adındakı `.enc` hissəsini silin):

```bash
sudo -u polis-ai node --input-type=module -e "
import { decryptBackup, readBackupKey } from '/opt/polis-akademiyasi-ai/src/backup-operations.mjs';
await decryptBackup(process.argv[1], process.argv[2], readBackupKey('/etc/polis-ai/backup.key'));" \
  /var/lib/polis-ai/AD.sqlite.enc /var/lib/polis-ai/AD.sqlite
```

Bərpanı istifadəyə verməzdən əvvəl ayrı serverdə bir dəfə sınayın.

## Tez-tez rast gəlinən xətalar

| Mesaj | Həll |
|---|---|
| "Production konfiqurasiyası natamamdır: ..." | `.env`-də adı çəkilən dəyişəni doldurun |
| "Deployment integrity yoxlaması uğursuz oldu" | Fayl dəyişib. Səbəbi bilinirsə, bütövlük faylını yenidən yaradın |
| `uncertain` xəbərdarlığı | Meta-nın mesajı qəbul edib-etmədiyi bəlli deyil. Təkrar göndərməyin |
