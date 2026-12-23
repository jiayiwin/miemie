# -*- coding: utf-8 -*-
"""莉刻素材平台小工具：提交 / 轮询 / 下载。
用法:
  python tools/liclick.py poll <image|music|model_3d> <task_id> <输出前缀> [超时秒]
  python tools/liclick.py run  <job.json>          # job.json 是任务数组，见 run_jobs
"""
import json, os, re, subprocess, sys, time, urllib.request, concurrent.futures as cf

NODE = "node"
def _entry():
    root = r"C:\Program Files\nodejs"
    shim = open(os.path.join(root, "atlas-skillhub"), encoding="utf-8", errors="replace").read()
    m = re.search(r'node_modules/[^"\s]+?\.(?:c|m)?js', shim)
    return os.path.join(root, m.group(0).replace("/", os.sep))
ENTRY = _entry()

def call(tool, args=None, files=None, kv=None, timeout=400):
    cmd = [NODE, ENTRY, "gateway", "call-tool", "--service", "liclick", "--tool", tool]
    if args is not None: cmd += ["--args", json.dumps(args, ensure_ascii=True)]
    for k, v in (files or {}).items(): cmd += ["--file", f"{k}={v}"]
    for k, v in (kv or {}).items(): cmd += [f"{k}={v}"]
    p = subprocess.run(cmd, capture_output=True, timeout=timeout)
    out = p.stdout.decode("utf-8", "replace") + p.stderr.decode("utf-8", "replace")
    m = re.search(r"\{.*\}", out, re.S)
    text = out
    if m:
        try:
            j = json.loads(m.group(0))
            text = "\n".join(c.get("text", "") for c in j.get("content", [])) or out
        except Exception: pass
    return text

URL = re.compile(r"https?://[^\s\"'<>)\]]+")
def poll(kind, task_id, prefix, timeout=900):
    t0 = time.time()
    while time.time() - t0 < timeout:
        txt = call("get_task_status", kv={"task_id": task_id, "task_type": kind})
        if re.search(r'"status"\s*:\s*"Failed"', txt): return ("failed", txt[:600])
        urls = URL.findall(txt)
        if urls and ("完成" in txt or '"Finished"' in txt): return ("ok", download(urls, prefix), txt)
        time.sleep(12)
    return ("timeout", task_id)

def download(urls, prefix):
    os.makedirs(os.path.dirname(prefix) or ".", exist_ok=True)
    seen, out, n = set(), [], 0
    for u in urls:
        base = u.split("?")[0]
        if base in seen: continue
        seen.add(base)
        ext = os.path.splitext(base)[1].lower()
        if ext not in (".png",".jpg",".jpeg",".webp",".gif",".wav",".mp3",".glb",".fbx",".obj",".mp4",".zip"): ext = ext or ".bin"
        n += 1
        dst = f"{prefix}_{n}{ext}"
        for i in range(3):
            try:
                req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=180) as r, open(dst, "wb") as f: f.write(r.read())
                out.append(dst); break
            except Exception as e:
                if i == 2: out.append(f"DOWNLOAD-FAILED {base} {e}")
                time.sleep(2)
    return out

def submit(tool, args):
    txt = call(tool, args=args)
    m = re.search(r"task_id[\"=:\s]+([0-9a-f-]{20,})", txt)
    if m: return ("task", m.group(1), txt)
    urls = URL.findall(txt)
    if urls: return ("done", urls, txt)
    return ("error", txt[:900], txt)

def upload(path, asset_type="image"):
    """并发上传会被限流，失败就退避重试"""
    import random
    txt = ""
    for i in range(7):
        try:
            txt = call("upload_asset", files={"file_path": path}, kv={"asset_type": asset_type})
            m = re.search(r"asset_id[\"'=:：\s]+([0-9A-Za-z_-]{6,})", txt)
            if m: return m.group(1)
        except Exception as e: txt = repr(e)
        time.sleep(2 + i * 2.5 + random.random() * 3)
    print("UPLOAD-ERR", path, txt[:300].replace("\n", " "), flush=True)
    return None

KIND = {"generate_image": "image", "generate_music": "music", "generate_model_3d": "model_3d", "generate_video": "video"}
def run_job(j):
    """{tool, args, out, upload:{参数名:本地图}, ref_images:[本地图], timeout}"""
    t0 = time.time(); args = dict(j["args"])
    for k, p in (j.get("upload") or {}).items():
        aid = upload(p, "model_3d" if p.lower().endswith((".glb",".fbx",".obj")) else "image")
        if not aid: return j["out"], "upload-failed", p
        args[k] = "asset:" + aid
    if j.get("ref_images"):
        refs = [{"asset_id": upload(p), "type": "image"} for p in j["ref_images"]]
        args.setdefault("extra_params", {})["reference_images"] = refs
    r = None
    for attempt in range(3):
        r = submit(j["tool"], args)
        if r[0] != "error": break
        time.sleep(8 * (attempt + 1))
    if r[0] == "error": return j["out"], "error", r[1]
    if r[0] == "done": return j["out"], "ok", download(r[1], j["out"])
    res = poll(KIND[j["tool"]], r[1], j["out"], j.get("timeout", 1200))
    return j["out"], res[0], res[1], f"{time.time()-t0:.0f}s", r[1]

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if sys.argv[1] == "poll":
        r = poll(sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]) if len(sys.argv) > 5 else 900)
        print(r[0], r[1])
    elif sys.argv[1] == "run":
        jobs = json.load(open(sys.argv[2], encoding="utf-8"))
        with cf.ThreadPoolExecutor(max_workers=int(sys.argv[3]) if len(sys.argv) > 3 else 6) as ex:
            for f in cf.as_completed([ex.submit(run_job, j) for j in jobs]):
                try: print(*f.result(), flush=True)
                except Exception as e: print("EXC", repr(e), flush=True)
