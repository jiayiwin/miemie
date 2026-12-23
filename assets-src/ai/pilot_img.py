# -*- coding: utf-8 -*-
import json,sys
STYLE=("Made entirely of needle-felted wool with visible soft fibres and a few embroidered stitches, rounded chunky toy-like proportions, "
"simple clean readable shapes, handcrafted miniature, same material and craft style as the reference image. Single object only, whole object visible and centred with generous margin, "
"plain seamless light grey background, soft even studio lighting, no cast shadow, no ground plane, no text, no watermark.")
items={
 "dumplings":"A round blue-and-white porcelain-pattern plate piled with nine plump crescent dumplings. View from slightly above.",
 "lantern":"A round red Chinese New Year lantern with vertical ribs, golden cap on top and bottom, and a golden tassel hanging below. Straight front view.",
 "house":"A small traditional northern Chinese courtyard house: grey brick walls, red wooden door in the middle, two glowing warm lattice windows, curved grey tiled roof covered with thick soft snow, two tiny red lanterns under the eaves. Straight front view, slightly from above.",
 "nian":"The Nian beast from Chinese legend as a big, round, grumpy but cute monster: chunky body, teal-blue wool fur, huge fluffy orange-red mane, one short golden horn on the forehead, big round yellow eyes, wide mouth with two small blunt white fangs, bushy tail, four short thick legs, standing on all fours. Straight front view.",
 "stool":"A simple round wooden stool with a red cushion on top and four short legs. View from slightly above.",
}
jobs=[{"tool":"generate_image","out":f"assets-src/ai/img/{k}","ref_images":["assets-src/concept/key1_1.png"],
 "args":{"model":"gpt-image-2.6-flare","prompt":v+" "+STYLE,"extra_params":{"aspect_ratio":"1:1","image_size":"1K","quality":"high","n":1,"name":"baang "+k}}} for k,v in items.items()]
jobs.append({"tool":"generate_image","out":"assets-src/concept/logo2","ref_images":["assets-src/concept/logo1_1.png"],
 "args":{"model":"gpt-image-2.6-sunburst","prompt":"Redraw this exact felt lettering logo 「羊气冲天」 with the same red felt, golden stitching, cream outline, golden ram horns on 羊 and thin red yarn thread, but with two changes. First: the character 天 must be a completely standard, unmistakable 天, its top stroke is a flat straight horizontal bar with no upward curve and nothing attached to it. Second: the long vertical stroke of the character 冲 extends upward far above the other characters like a rising firework rocket and ends in a golden felt firework burst with small sparks and stars above it. Correct Chinese characters, one line, bold and legible. Fully transparent background, no other text.",
 "extra_params":{"aspect_ratio":"16:9","image_size":"2K","quality":"high","n":3,"background":"transparent","output_format":"png","name":"baang logo2"}}})
json.dump(jobs,open("assets-src/ai/pilot_img.json","w",encoding="utf-8"),ensure_ascii=False,indent=1)
