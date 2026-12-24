"""Serien-Bibel: Stil, Figuren und Produktionswerte fuer 'OBSTVIERTEL'.

Die Bild-Prompts werden aus Szene + Figurenbeschreibung + STYLE zusammengesetzt,
damit jede Figur in allen 30 Folgen gleich aussieht.
"""

SERIES = "OBSTVIERTEL"

# Videoslash-Einstellungen
IMAGE_MODEL = "flux2-pro"
IMAGE_PARAMS = {"aspect_ratio": "9:16", "resolution": "1 MP", "output_format": "jpg",
                "output_quality": 95, "safety_tolerance": 3}
VOICE_ID = "MOobAhvMBJkbFpZUIZ7N"          # "Dark, German voice"
VOICE_ALT = "j6tJ8jbxXyUvoq0QGMNY"         # "Christian Plasa - Deep Narration"
TARGET_SECONDS = 90
MIN_SHOT, MAX_SHOT = 3.0, 5.0

STYLE = (
    "hyperrealistic cinematic film still, vertical 9:16 frame, characters are humans with a giant "
    "photorealistic fruit as their head, the fruit has a realistic expressive face with eyes and mouth "
    "formed naturally from the fruit skin, real fruit texture and pores, gritty German city crime drama, "
    "dark moody low-key lighting, wet reflections, teal and orange color grade, 35mm lens, shallow depth "
    "of field, subtle film grain, ultra detailed, no text, no watermark"
)

CHARACTERS = {
    "BRUNO": "Bruno, a broad-shouldered man whose head is a giant glossy deep-blue blueberry with a small "
             "star-shaped crown on top, huge intense eyes, furious frown, a small scar on the cheek, "
             "wearing a black puffer jacket and a silver chain",
    "DRAGO": "Drago, a man whose head is a giant hot-pink dragon fruit with green-tipped spiky scales, "
             "glowing angry eyes and gritted teeth, wearing a black leather jacket",
    "ANDI": "Andi, a huge muscular man whose head is a giant pineapple with a tall spiky green crown, "
            "stoic grim face, wearing a grey tracksuit",
    "OSKAR": "Oskar, a slim young man whose head is a giant bright orange with a tiny green leaf on top, "
             "nervous wide eyes, wearing a black hoodie",
    "ZITRONE": "Kommissar Zitrone, a police detective whose head is a giant yellow lemon with a sour, "
               "suspicious expression and narrowed eyes, wearing a beige trench coat and a police badge",
    "BIRNE": "Benno Birne, a lanky man whose head is a giant green pear, shifty eyes and a sly smirk, "
             "wearing a worn black leather jacket",
    "KOKOS": "Don Kokos, an old crime boss whose head is a giant hairy brown coconut with deep wrinkles "
             "and cold calm eyes, wearing an expensive dark tailored suit and gold rings",
    "PAPRIKA": "Paprika, a menacing enforcer whose head is a giant shiny red bell pepper with a furious face, "
               "wearing a white medical face mask under his eyes and a black tactical jacket",
    "APFEL": "Apfel, a skinny teenage hacker whose head is a giant shiny green apple with clever eyes, "
             "wearing a grey hoodie and headphones around the neck",
    "COPS": "police officers, German police in dark blue uniforms with helmets and vests",
}

HASHTAGS = ["#obstviertel", "#kiserie", "#aivideo", "#fruchtserie", "#serie", "#fyp", "#viral",
            "#deutsch", "#storytime", "#crime"]
