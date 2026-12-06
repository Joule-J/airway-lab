# AIRWAY Lab — web sitesi

Solunum yolları üzerine çalışan laboratuvar için statik portföy sitesi.
Build adımı yok: düz HTML + CSS + JS. Cloudflare Pages'e doğrudan yüklenebilir.

## Yapı

```
index.html            Ana sayfa (hero, hakkında, araştırmalar, ekip, yayınlar, haberler)
research.html         Araştırma programları (açılır liste)
team.html             Ekip (gruplara göre filtre)
person.html           Kişi profil sayfası (person.html?id=<kişi-id>)
publications.html     Yayınlar (yıl / konu / arama filtresi)
404.html              Bulunamadı sayfası
content/*.json        >>> TÜM İÇERİK BURADA (şu an sahte veri) <<<
admin/                İçerik yönetim paneli (Sveltia CMS) → siteadi/admin
assets/js/data.js     content/*.json dosyalarını yükler (window.LAB)
assets/js/main.js     Ortak header/footer, animasyonlar, sayfa render'ları
assets/js/airway.js   Ana sayfadaki nefes alan akciğer + bronş ağacı (fareye tepki verir)
assets/css/style.css  Stiller (renkler en üstte :root içinde)
assets/img/           Fotoğraflar buraya (panelden yüklenenler: assets/img/uploads/)
assets/img/logo/      Logo (mark.svg, logo.svg) — Codex CLI ile tasarlandı
_headers              Cloudflare Pages güvenlik/cache header'ları
```

## İçeriği güncellemek

**Panelden (önerilen):** `https://<site>/admin` adresine gidip GitHub ile giriş yapın.
Kişi, yayın, proje, duyuru ekleyin/düzenleyin, fotoğraf yükleyin → **Save**.
Değişiklik GitHub'a commit olarak gider, Cloudflare Pages 1-2 dakikada yeniden yayınlar.
Her değişiklik Git geçmişinde durur, gerekirse geri alınabilir.

**Elle:** `content/*.json` dosyalarını düzenleyin.

| Dosya | İçerik |
|---|---|
| `content/site.json` | Genel bilgiler, misyon, "şu an", açık pozisyonlar, partnerler |
| `content/research.json` | Araştırma programları |
| `content/team.json` | Ekip |
| `content/publications.json` | Yayınlar |
| `content/projects.json` | Projeler / haber kartları |
| `content/news.json` | Kısa duyurular |

Her kişinin profil sayfası `id` alanından otomatik oluşur; yayınlar yazar listesindeki
"Soyad A" formatından eşleştirilir (ör. "Koç E"). Fotoğraf yoksa otomatik baş harf görseli çıkar.

## Admin panelini kurmak (bir kerelik)

1. **GitHub reposu:** bu klasörü bir GitHub reposuna push edin, Cloudflare Pages'i o repoya
   bağlayın (aşağıda "Seçenek A").
2. **Giriş sunucusu (Sveltia CMS Authenticator):** https://github.com/sveltia/sveltia-cms-auth
   reposundaki "Deploy to Cloudflare Workers" adımlarını izleyin. Worker adresini not edin
   (ör. `https://sveltia-cms-auth.<hesap>.workers.dev`).
3. **GitHub OAuth App:** https://github.com/settings/applications/new
   - Homepage URL: sitenin adresi
   - Authorization callback URL: `<worker adresi>/callback`
   - Client ID ve Client Secret'ı Worker'ın ortam değişkenlerine girin
     (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`; isteğe bağlı `ALLOWED_DOMAINS` = site alan adı).
     Değişken adlarını sveltia-cms-auth README'sinden doğrulayın.
4. **`admin/config.yml`:** `repo: OWNER/REPO` ve `base_url:` satırlarını doldurun, push edin.
5. **Kullanıcılar:** paneli kullanacak kişileri GitHub reposuna *collaborator* (Write yetkisi)
   olarak ekleyin. Repoya yazma yetkisi olmayan kimse kaydedemez.

Kurulumdan önce denemek için: Chrome/Edge'de `http://localhost:8787/admin/` →
"Work with Local Repository" → bu klasörü seçin. Değişiklikler doğrudan diske yazılır.

## Lokalde çalıştırma

```bash
python3 -m http.server 8787
```
Sonra http://localhost:8787 adresini açın.

## Cloudflare Pages'e yayınlama

**Seçenek A — GitHub ile (önerilen):**
1. Bu klasörü bir GitHub reposuna push edin.
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
3. Build command: *(boş)*, Build output directory: `/`
4. Deploy. Her push'ta otomatik yayınlanır.

**Seçenek B — Wrangler CLI ile:**
```bash
npx wrangler pages deploy . --project-name airway-lab
```

Özel alan adı: Pages projesi → Custom domains.
