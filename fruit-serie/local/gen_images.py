#!/usr/bin/env python3
"""Erzeugt die Bilder einer Folge lokal (ohne GPU, ohne Abo) mit SDXL + SDXL-Lightning (4 Schritte).

    python gen_images.py <manifest.json> <folge> <ausgabeordner> <modellordner>

Lizenzen: SDXL base 1.0 und SDXL-Lightning stehen unter OpenRAIL++ (kommerzielle Nutzung erlaubt).
Bereits vorhandene Bilder werden uebersprungen, der Lauf kann also jederzeit fortgesetzt werden.
"""
import json, sys, time
from pathlib import Path

import torch
from diffusers import EulerDiscreteScheduler, StableDiffusionXLPipeline, UNet2DConditionModel
from safetensors.torch import load_file

manifest, ep_no, out, models = sys.argv[1], int(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4])
out.mkdir(parents=True, exist_ok=True)
ep = next(e for e in json.load(open(manifest))["episodes"] if e["episode"] == ep_no)

torch.set_num_threads(max(1, torch.get_num_threads()))
dtype = torch.bfloat16
base = models / "sdxl-base"
unet = UNet2DConditionModel.from_config(base / "unet" / "config.json")
unet.load_state_dict(load_file(models / "sdxl_lightning_4step_unet.safetensors"))
pipe = StableDiffusionXLPipeline.from_pretrained(base, unet=unet, torch_dtype=dtype, variant="fp16")
pipe.scheduler = EulerDiscreteScheduler.from_config(pipe.scheduler.config, timestep_spacing="trailing")
pipe.to(dtype=dtype)
pipe.set_progress_bar_config(disable=True)

# Lokales Modell: getestete Formulierungen (SDXL braucht "X-headed ... has eyes, eyebrows and a mouth").
# Nur die erste Figur einer Szene bekommt die volle Beschreibung, sonst vermischt SDXL die Figuren.
FULL = {
    "BRUNO": "an angry blueberry fruit monster man, giant round dark blue blueberry head with angry eyes, eyebrows and a mouth, no hair, black puffer jacket, silver chain",
    "DRAGO": "an angry dragonfruit monster man, man-sized, giant pink dragon fruit head with angry eyes, eyebrows and teeth, black leather jacket",
    "ANDI": "an angry pineapple-headed huge man, the giant pineapple has eyes, eyebrows and a mouth, grey tracksuit",
    "OSKAR": "a nervous orange fruit monster young man, giant round citrus orange head with wide eyes, eyebrows and a mouth on the orange peel, no hair, black hoodie with hood down",
    "ZITRONE": "a suspicious lemon-headed detective, the giant yellow lemon fruit has narrowed eyes, eyebrows and a mouth, no hair, no human face, beige trench coat",
    "BIRNE": "a sly pear-headed man, the giant green pear fruit has shifty eyes, eyebrows and a smirking mouth, no hair, no human face, leather jacket",
    "KOKOS": "an old coconut-headed boss, the giant brown coconut has cold eyes, eyebrows and a mouth, dark suit, gold rings",
    "PAPRIKA": "an angry red bell pepper-headed man, the giant red pepper has eyes and eyebrows, white face mask, black jacket",
    "APFEL": "a clever green apple-headed teenager, the giant green apple has eyes, eyebrows and a mouth, grey hoodie",
    "COPS": "German police officers",
}
SHORT = {"BRUNO": "a blueberry-headed man", "DRAGO": "a dragonfruit-headed man", "ANDI": "a pineapple-headed man",
         "OSKAR": "an orange-headed man", "ZITRONE": "a lemon-headed detective", "BIRNE": "a pear-headed man",
         "KOKOS": "a coconut-headed man", "PAPRIKA": "a red pepper-headed man", "APFEL": "an apple-headed teen",
         "COPS": "police officers"}

import re
def local_prompt(scene):
    tags = re.findall(r"\{(\w+)\}", scene)
    lead = ""
    if tags:                                   # Hauptfigur nach vorne, Szene danach
        lead = FULL[tags[0]] + ", "
        scene = scene.replace("{" + tags[0] + "}", "he", 1)
    for k, v in SHORT.items():
        scene = scene.replace("{" + k + "}", v)
    return "hyperrealistic cinematic photo, " + lead + scene + ", dark moody lighting, film grain"

NEG = "cartoon, anime, 3d render, drawing, text, watermark, logo, blurry, deformed hands, extra limbs, low quality"

SEED_OFFSET = {int(k): int(v) for k, v in (a.split(":") for a in sys.argv[5:])}  # z.B. 3:100 = neuer Versuch
for s in ep["scenes"]:
    f = out / f"bild_{s['shot']:02d}.png"
    if f.exists():
        continue
    t = time.time()
    g = torch.Generator().manual_seed(1000 * ep_no + s["shot"] + SEED_OFFSET.get(s["shot"], 0))
    img = pipe(prompt=local_prompt(s["scene"]), negative_prompt=NEG, num_inference_steps=4,
               guidance_scale=0, width=768, height=1344, generator=g).images[0]
    img.save(f)
    print(f"Bild {s['shot']:02d} fertig in {time.time() - t:.0f}s", flush=True)
