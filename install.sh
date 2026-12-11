#!/usr/bin/env bash
# Balta - Raspberry Pi kurulum betiği (Raspberry Pi OS 64-bit / Debian)
set -e
cd "$(dirname "$0")"
DIR="$(pwd)"

need_node=1
if command -v node >/dev/null; then
  major=$(node -p 'process.versions.node.split(".")[0]')
  minor=$(node -p 'process.versions.node.split(".")[1]')
  if [ "$major" -gt 22 ] || { [ "$major" -eq 22 ] && [ "$minor" -ge 13 ]; }; then need_node=0; fi
fi
if [ "$need_node" = 1 ]; then
  echo ">> Node.js 22 kuruluyor..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
echo ">> Node $(node -v)"

# Ücretsiz yerel yapay zekâ (Ollama) + model
if ! command -v ollama >/dev/null; then
  echo ">> Ollama (yerel yapay zekâ) kuruluyor..."
  curl -fsSL https://ollama.com/install.sh | sh
fi
MODEL=$(grep -E '^OLLAMA_MODEL=' .env 2>/dev/null | cut -d= -f2)
MODEL=${MODEL:-qwen2.5:3b}
# Pi'de 7B model çok yavaş: 8 GB altı bellekte küçük modele geç (kural modu)
MEM_GB=$(awk '/MemTotal/ {print int($2/1024/1024)}' /proc/meminfo)
if [ "${MEM_GB:-0}" -lt 8 ] && [ "$MODEL" != "qwen2.5:3b" ]; then
  echo ">> Bellek ${MEM_GB} GB: Pi için küçük model (qwen2.5:3b) seçildi"
  MODEL=qwen2.5:3b; sed -i "s/^OLLAMA_MODEL=.*/OLLAMA_MODEL=$MODEL/" .env
fi
echo ">> Yapay zekâ modeli indiriliyor: $MODEL (yaklaşık 2 GB, biraz sürebilir)..."
ollama pull "$MODEL"

echo ">> Paketler kuruluyor..."
npm install --omit=dev

if [ ! -f .env ]; then
  cp .env.example .env
  echo ">> .env oluşturuldu. ANTHROPIC_API_KEY ve PANEL_PASSWORD değerlerini girin:  nano $DIR/.env"
fi

echo ">> systemd servisi kuruluyor..."
sed "s#__USER__#$USER#; s#__DIR__#$DIR#" balta.service | sudo tee /etc/systemd/system/balta.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable balta

IP=$(hostname -I | awk '{print $1}')
echo
echo "Kurulum tamam."
echo "  1) .env dosyasında panel şifresini belirleyin:   nano $DIR/.env"
echo "  2) Başlatın:                    sudo systemctl start balta"
echo "  3) Paneli açın:                 http://$IP:8080  (kullanıcı: balta)"
echo "  Loglar:                         journalctl -u balta -f"
