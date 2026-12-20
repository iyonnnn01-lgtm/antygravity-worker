import json
import os
import platform
from datetime import datetime, timezone

os.makedirs("output", exist_ok=True)

info = {
    "worker": "antygravity-worker",
    "runtime": f"python {platform.python_version()}",
    "platform": f"{platform.system()} {platform.machine()}",
    "timestamp": datetime.now(timezone.utc).isoformat(),
}

out_file = os.path.join("output", "python-info.json")
with open(out_file, "w", encoding="utf-8") as f:
    json.dump(info, f, indent=2)

print("Selesai:", out_file)
print(json.dumps(info, indent=2))
