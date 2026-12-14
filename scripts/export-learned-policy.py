"""Convert trusted, local PyTorch weights into browser-compatible NetSpec JSON."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import struct

import torch

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("checkpoint", type=Path)
parser.add_argument("config", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--nickname", default="")
args = parser.parse_args()

config = json.loads(args.config.read_text(encoding="utf-8"))
ruleset = config["ruleset"]
obs_version = config["obs_version"]
# Glory r2/r3 は観測 v3、メセナ m1 は観測 m1（研究側 mecenat/match.ts）
if not ((ruleset in ("r2", "r3") and obs_version == 3) or (ruleset == "m1" and obs_version == "m1")):
    parser.error("Expected Glory r2/r3 / observation v3, or Mecenat m1 / observation m1")

state = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
width, input_size = state["encoder.0.weight"].shape
if width != config["width"]:
    parser.error("Checkpoint width does not match its config")

tensors = {}
for name, value in state.items():
    values = value.to(dtype=torch.float32).flatten().tolist()
    tensors[name] = base64.b64encode(struct.pack(f"<{len(values)}f", *values)).decode("ascii")

sha256 = hashlib.sha256(args.checkpoint.read_bytes()).hexdigest()
payload = {
    "input_size": input_size, "width": width, "tensors": tensors,
    "obs_version": obs_version, "ruleset": ruleset, "name": args.checkpoint.parent.name + "/" + args.checkpoint.name,
    "sha256": sha256,
}
if args.nickname:
    payload["nickname"] = args.nickname

args.output.parent.mkdir(parents=True, exist_ok=True)
args.output.write_text(json.dumps(payload, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"exported {payload['name']} ({ruleset}, nickname={args.nickname or '-'}) sha256={sha256}")
