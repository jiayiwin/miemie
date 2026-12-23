import json,sys
sys.path.insert(0,'tools'); import liclick as L, concurrent.futures as cf
E={"hf":("assets-src/ai/hero/hero_front_1.png","Edit this image: remove the small white pom-pom that sticks out at the right side of the body, so the round woolly body outline is symmetrical. Keep everything else exactly identical: blank face without eyes, cheeks, smile, horns, ears, ribbon, scarf, single bell, lighting and background."),
   "hb":("assets-src/ai/hero/hero_back_1.png","Edit this image: this is the back view of the lamb. Remove the golden bell and remove the red ribbon bow, replace them with the same curly cream wool and plain red scarf. Keep the round pom-pom tail in the centre. Keep everything else exactly identical, including lighting and background."),
   "hl":("assets-src/ai/hero/hero_left_1.png","Edit this image: keep the exact same lamb in strict left profile. Make the woolly body perfectly round. Keep one single golden bell only at the very front under the chin, keep the pom-pom tail at the back. Keep blank face without eyes, everything else identical.")}
def one(k):
    src,p=E[k]; return L.run_job({"tool":"generate_image","out":f"assets-src/ai/hero/{k}","ref_images":[src],"args":{"model":"gpt-image-2.6-sunburst","prompt":p,"extra_params":{"aspect_ratio":"1:1","image_size":"1K","quality":"high","n":1,"name":"baang "+k}}})
with cf.ThreadPoolExecutor(3) as ex:
    for r in ex.map(one,E): print(*r,flush=True)
def m(cfg):
    n,up,face=cfg; return L.run_job({"tool":"generate_model_3d","out":f"assets-src/ai/hero/{n}","upload":up,"args":{"request_type":"generation","model":"tripo-h3.5","extra_params":{"face_count":36000,"enable_pbr":False,"texture_quality":"detailed"}}})
C=[("m_flb",{"front":"assets-src/ai/hero/hf_1.png","left":"assets-src/ai/hero/hl_1.png","back":"assets-src/ai/hero/hb_1.png"},0),("m_f",{"front":"assets-src/ai/hero/hf_1.png"},0),("m_fb",{"front":"assets-src/ai/hero/hf_1.png","back":"assets-src/ai/hero/hb_1.png"},0)]
with cf.ThreadPoolExecutor(3) as ex:
    for r in ex.map(m,C): print(*r,flush=True)
