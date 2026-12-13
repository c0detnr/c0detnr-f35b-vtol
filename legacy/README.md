# Eski sürümler

V1'den V8.8'e kadar olan sürümlerin arşivi. Güncel oyun proje kökündeki `index.html` ve `src/` içindedir, yeni geliştirme burada yapılmaz.

- Sunucuyla aç: `./start.sh --version 88` (3, 4, 6, 7, 8, 83–88). Adresler eskisi gibi: `http://127.0.0.1:8000/v88.html`.
- Sunucusuz aç: bu klasördeki HTML dosyasını çift tıkla.
- Test: `node legacy/tests-v88.cjs`
- Kılavuzlar `docs/` içindedir. Orada geçen dosya adları bu klasöre göredir.
- `world-v5/`, V5 arazi önizlemesidir.
- `config.js` ve `vendor/`, V3 ve V4 sayfalarının kullandığı kopyalardır. Güncel oyunu etkilemez.
