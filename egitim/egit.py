# Balta Hive - Modeli bu iş için eğitme (LoRA ince ayarı)
#
# Ne yapar: hazır bir açık modeli, Balta Hive'ın eğitim verisiyle (balta-hive-egitim.jsonl) ince ayarlar
# ve Ollama'nın çalıştırabileceği tek bir dosyaya (GGUF) çevirir.
#
# Nerede çalışır: NVIDIA ekran kartı gerekir.
#   - Ücretsiz Google Colab (T4, 16 GB)  -> en kolayı, egitim/README.md'deki adımlar
#   - RTX 3050/3060 (6 GB) olan bir bilgisayar (Linux ya da Windows'ta WSL2)
#
# Kullanım:
#   pip install unsloth
#   python egit.py balta-hive-egitim.jsonl
# Çıktı: balta-hive-gguf/ klasörü (içinde .gguf dosyası ve Modelfile)

import json, os, sys

VERI = sys.argv[1] if len(sys.argv) > 1 else "balta-hive-egitim.jsonl"
# Varsayılan: Balta Hive'ın kullandığı qwen2.5:7b ile aynı model (Colab T4'te rahat eğitilir).
# 6 GB kartta yerelde eğitecekseniz: BASE=unsloth/Qwen2.5-3B-Instruct-bnb-4bit
BASE = os.environ.get("BASE", "unsloth/Qwen2.5-7B-Instruct-bnb-4bit")
ADIM = int(os.environ.get("ADIM", "0"))        # 0 = veri büyüklüğüne göre otomatik
CIKTI = os.environ.get("CIKTI", "balta-hive-gguf")

from unsloth import FastLanguageModel
from unsloth.chat_templates import get_chat_template, train_on_responses_only
from datasets import Dataset
from trl import SFTTrainer, SFTConfig

model, tokenizer = FastLanguageModel.from_pretrained(BASE, max_seq_length=4096, load_in_4bit=True)
model = FastLanguageModel.get_peft_model(
    model, r=16, lora_alpha=16, lora_dropout=0,
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    use_gradient_checkpointing="unsloth", random_state=10213,
)
sablon = "gemma-3" if "gemma" in BASE.lower() else "qwen-2.5"
tokenizer = get_chat_template(tokenizer, chat_template=sablon)

kayitlar = [json.loads(l) for l in open(VERI, encoding="utf-8") if l.strip()]
print(f"{len(kayitlar)} örnek yüklendi")
veri = Dataset.from_list([{"text": tokenizer.apply_chat_template(k["messages"], tokenize=False)} for k in kayitlar])
adim = ADIM or min(600, max(120, len(kayitlar) // 2))  # ~2 tur

trainer = SFTTrainer(
    model=model, tokenizer=tokenizer, train_dataset=veri,
    args=SFTConfig(
        dataset_text_field="text", max_seq_length=4096,
        per_device_train_batch_size=1, gradient_accumulation_steps=8,
        warmup_steps=10, max_steps=adim, learning_rate=2e-4,
        logging_steps=10, optim="adamw_8bit", weight_decay=0.01,
        lr_scheduler_type="linear", seed=10213, output_dir="egitim-cikti", report_to="none",
    ),
)
# Sadece modelin cevabı (JSON) üzerinden öğren; bağlamı ezberlemeye çalışma
if sablon == "gemma-3":
    trainer = train_on_responses_only(trainer, instruction_part="<start_of_turn>user\n", response_part="<start_of_turn>model\n")
else:
    trainer = train_on_responses_only(trainer, instruction_part="<|im_start|>user\n", response_part="<|im_start|>assistant\n")
trainer.train()

# Hızlı kontrol: eğitim verisinden bir örnek
FastLanguageModel.for_inference(model)
ornek = kayitlar[0]["messages"][:2]
girdi = tokenizer.apply_chat_template(ornek, add_generation_prompt=True, return_tensors="pt").to("cuda")
cikti = model.generate(input_ids=girdi, max_new_tokens=300, temperature=0.1)
print("Örnek yanıt:", tokenizer.decode(cikti[0][girdi.shape[1]:], skip_special_tokens=True))

# Ollama için tek dosya (4 bit, ~2.5-4.5 GB)
model.save_pretrained_gguf(CIKTI, tokenizer, quantization_method="q4_k_m")
gguf = sorted(f for f in os.listdir(CIKTI) if f.endswith(".gguf"))[-1]
modelfile = getattr(tokenizer, "_ollama_modelfile", None)
with open(os.path.join(CIKTI, "Modelfile"), "w", encoding="utf-8") as f:
    if modelfile:
        f.write(modelfile.replace("{__FILE_LOCATION__}", f"./{gguf}"))
    else:
        f.write(f"FROM ./{gguf}\nPARAMETER temperature 0\n")
print(f"\nBitti. '{CIKTI}' klasörünü Balta Hive bilgisayarına kopyalayıp şunu çalıştırın:")
print(f"  cd {CIKTI}\n  ollama create balta-hive -f Modelfile")
print("Sonra .env dosyasında OLLAMA_MODEL=balta-hive yapıp Balta'yı yeniden başlatın.")
