"""Erzeugt die Szenenbilder lokal mit Stable Diffusion XL (SDXL-Lightning, 4 Schritte, CPU).

Aufruf:
  python3 tiktok/make_images.py tiktok/folge1_doener              # alle fehlenden Szenen
  python3 tiktok/make_images.py tiktok/folge1_doener --nur 1,4    # nur bestimmte Szenen
  python3 tiktok/make_images.py tiktok/folge1_doener --varianten 3  # mehrere Versionen zur Auswahl

Bilder landen in <ordner>/bilder/szene_NN.png (Varianten: szene_NN_v2.png ...).
Vorhandene Bilder werden nicht überschrieben, außer mit --neu.
Modelle: SDXL base 1.0 (OpenRAIL++), SDXL-Lightning (OpenRAIL++), sdxl-vae-fp16-fix (MIT).
"""
import argparse, json, os, time
from pathlib import Path

os.environ.setdefault('HF_HUB_DISABLE_XET', '1')

import torch
from diffusers import AutoencoderKL, EulerDiscreteScheduler, StableDiffusionXLPipeline, UNet2DConditionModel
from huggingface_hub import hf_hub_download
from safetensors.torch import load_file

BASE = 'stabilityai/stable-diffusion-xl-base-1.0'
W, H = 768, 1344
DT = torch.bfloat16


def load_pipe():
    torch.set_num_threads(os.cpu_count())
    unet = UNet2DConditionModel.from_config(BASE, subfolder='unet')
    unet.load_state_dict(load_file(hf_hub_download('ByteDance/SDXL-Lightning', 'sdxl_lightning_4step_unet.safetensors')))
    vae = AutoencoderKL.from_pretrained('madebyollin/sdxl-vae-fp16-fix')
    pipe = StableDiffusionXLPipeline.from_pretrained(BASE, unet=unet, vae=vae, variant='fp16', torch_dtype=DT)
    pipe.to(DT)
    pipe.scheduler = EulerDiscreteScheduler.from_config(pipe.scheduler.config, timestep_spacing='trailing')
    pipe.set_progress_bar_config(disable=True)
    return pipe


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('folder')
    ap.add_argument('--nur', default='')
    ap.add_argument('--varianten', type=int, default=1)
    ap.add_argument('--neu', action='store_true')
    ap.add_argument('--seed', type=int, default=0)
    a = ap.parse_args()
    folder = Path(a.folder).resolve()
    data = json.loads((folder / 'szenen.json').read_text(encoding='utf-8'))
    only = {int(x) for x in a.nur.split(',') if x.strip()}
    out = folder / 'bilder'
    out.mkdir(exist_ok=True)
    jobs = []
    for sc in data['szenen']:
        if only and sc['nr'] not in only:
            continue
        for v in range(1, a.varianten + 1):
            name = f"szene_{sc['nr']:02d}{'' if v == 1 else f'_v{v}'}.png"
            if (out / name).exists() and not a.neu:
                continue
            jobs.append((sc, v, out / name))
    if not jobs:
        print('Nichts zu tun: alle Bilder sind schon da (mit --neu überschreiben).')
        return
    print(f'Lade Bildmodell … ({len(jobs)} Bilder zu erzeugen)', flush=True)
    pipe = load_pipe()
    for sc, v, path in jobs:
        prompt = f"{data['sd_stil']}, {sc['sd_prompt']}"
        g = torch.Generator().manual_seed(a.seed + sc['nr'] * 100 + v)
        t = time.time()
        with torch.inference_mode():
            img = pipe(prompt, width=W, height=H, num_inference_steps=4, guidance_scale=0, generator=g).images[0]
        img.save(path)
        print(f'Szene {sc["nr"]:2d} v{v}: {time.time() - t:5.1f} s  -> {path.name}', flush=True)


if __name__ == '__main__':
    main()
