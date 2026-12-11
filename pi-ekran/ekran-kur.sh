#!/usr/bin/env bash
# Balta - Raspberry Pi'yi SADECE EKRAN yapar.
# Balta bilgisayarda çalışır; Pi açılınca o bilgisayardaki paneli dokunmatik ekranda tam ekran gösterir.
# Pi'ye yapay zekâ veya WhatsApp KURULMAZ, Pi'de hiçbir mesaj tutulmaz.
#
# Kullanım:  bash ekran-kur.sh "http://<bilgisayarin-ip>:8080/?ekran=1&anahtar=XXXX"
# (Adres, Windows'taki Balta kurulumunun sonunda yazdırılır.)
set -e

URL="$1"
if [ -z "$URL" ]; then
  echo "Bilgisayardaki Balta kurulumunun verdiği ekran adresini yapıştırın"
  echo "(örnek: http://<bilgisayarin-ip>:8080/?ekran=1&anahtar=...):"
  read -r URL
fi
case "$URL" in http://*|https://*) ;; *) echo "HATA: adres http:// ile başlamalı"; exit 1 ;; esac
case "$URL" in *ekran=1*) ;; *) case "$URL" in *\?*) URL="$URL&ekran=1" ;; *) URL="$URL/?ekran=1" ;; esac ;; esac

echo ">> Gerekli paketler kuruluyor (Chromium, imleç gizleyici)..."
sudo apt-get update -qq
if apt-cache show chromium >/dev/null 2>&1; then BR_PKG=chromium; else BR_PKG=chromium-browser; fi
sudo apt-get install -y "$BR_PKG" unclutter curl >/dev/null || sudo apt-get install -y "$BR_PKG" curl >/dev/null
BROWSER=$(command -v chromium || command -v chromium-browser)

mkdir -p "$HOME/.local/bin" "$HOME/.config/balta-ekran"
echo "$URL" > "$HOME/.config/balta-ekran/adres"

# Başlatıcı: bilgisayar açılana kadar bekler, sonra tam ekran açar; tarayıcı kapanırsa yeniden açar
cat > "$HOME/.local/bin/balta-ekran" <<SCRIPT
#!/usr/bin/env bash
URL=\$(cat "\$HOME/.config/balta-ekran/adres")
BASE=\$(echo "\$URL" | sed -E 's#^(https?://[^/?]+).*#\1#')
# Ekran kararmasın
xset s off -dpms 2>/dev/null || true
command -v unclutter >/dev/null && (unclutter -idle 0.5 -root >/dev/null 2>&1 &)
while true; do
  # Balta bilgisayarı açık mı? (açık değilse bekle)
  until curl -s -o /dev/null --max-time 3 "\$BASE/"; do sleep 5; done
  # Önceki çökmeden kalan "geri yükle" uyarısını temizle
  sed -i 's/"exited_cleanly":false/"exited_cleanly":true/; s/"exit_type":"[^"]*"/"exit_type":"Normal"/' \
    "\$HOME/.config/chromium/Default/Preferences" 2>/dev/null || true
  "$BROWSER" --kiosk "\$URL" --noerrdialogs --disable-infobars --no-first-run \\
    --disable-session-crashed-bubble --disable-translate --disable-features=TranslateUI \\
    --overscroll-history-navigation=0 --disable-pinch --check-for-update-interval=31536000 \\
    --password-store=basic --ozone-platform-hint=auto >/dev/null 2>&1
  sleep 3
done
SCRIPT
chmod +x "$HOME/.local/bin/balta-ekran"

# Masaüstü açılınca otomatik başlat (Raspberry Pi OS'un üç masaüstü türü için)
mkdir -p "$HOME/.config/autostart"
cat > "$HOME/.config/autostart/balta-ekran.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=Balta Ekranı
Exec=$HOME/.local/bin/balta-ekran
X-GNOME-Autostart-enabled=true
DESK
# labwc (Bookworm, 2024 sonrası)
mkdir -p "$HOME/.config/labwc"
touch "$HOME/.config/labwc/autostart"
grep -q balta-ekran "$HOME/.config/labwc/autostart" || echo "$HOME/.local/bin/balta-ekran &" >> "$HOME/.config/labwc/autostart"
# wayfire (Bookworm, 2023)
if [ -f "$HOME/.config/wayfire.ini" ] || command -v wayfire >/dev/null; then
  touch "$HOME/.config/wayfire.ini"
  grep -q '^\[autostart\]' "$HOME/.config/wayfire.ini" || printf '\n[autostart]\n' >> "$HOME/.config/wayfire.ini"
  grep -q balta-ekran "$HOME/.config/wayfire.ini" || sed -i "/^\[autostart\]/a balta = $HOME/.local/bin/balta-ekran" "$HOME/.config/wayfire.ini"
fi
# LXDE / X11 (eski sürümler)
if [ -d /etc/xdg/lxsession/LXDE-pi ]; then
  mkdir -p "$HOME/.config/lxsession/LXDE-pi"
  [ -f "$HOME/.config/lxsession/LXDE-pi/autostart" ] || cp /etc/xdg/lxsession/LXDE-pi/autostart "$HOME/.config/lxsession/LXDE-pi/autostart"
  grep -q balta-ekran "$HOME/.config/lxsession/LXDE-pi/autostart" || echo "@$HOME/.local/bin/balta-ekran" >> "$HOME/.config/lxsession/LXDE-pi/autostart"
fi
# Aynı başlatıcı iki kez açılmasın: autostart .desktop yalnızca diğerleri yoksa
if grep -q balta-ekran "$HOME/.config/labwc/autostart" 2>/dev/null && command -v labwc >/dev/null; then rm -f "$HOME/.config/autostart/balta-ekran.desktop"; fi

# Otomatik oturum açma + ekran kararmasını kapat
if command -v raspi-config >/dev/null; then
  sudo raspi-config nonint do_boot_behaviour B4 || true   # masaüstüne otomatik giriş
  sudo raspi-config nonint do_blanking 1 || true          # ekran kararmasın
fi

echo
echo "Tamam. Pi yeniden başlayınca Balta ekranı kendiliğinden açılacak:"
echo "  $URL"
echo "Adresi değiştirmek için:  nano ~/.config/balta-ekran/adres"
echo "Kaldırmak için:  rm ~/.local/bin/balta-ekran ~/.config/autostart/balta-ekran.desktop  (ve ~/.config/labwc/autostart içindeki satır)"
echo
read -r -p "Şimdi yeniden başlatılsın mı? [E/h] " a
case "$a" in h|H|hayir|hayır) ;; *) sudo reboot ;; esac
